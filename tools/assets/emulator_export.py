"""The emulator page's data (emulator/): p+40Ca elastic scattering, CH89, at E_cm = 25 MeV, from the
nuclear-emulators package itself.

  uv run python site/tools/assets/emulator_export.py      (from EnvS/)

theta = (V0, Ws, Wv): the potential is affine in theta, M(theta) = K + sum_k theta_k V_k + V_so, so
both the full-order DBMM blocks and each partial wave's RBM operators split into theta-independent
pieces the page recombines. One RBMEmulator per (l, j), POD on a Latin-hypercube training set over
the preset's bounds. Written to public/emulator/emulator.json; every array checked here against
the package's own solver and emulator before writing.
"""
import base64
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve()
SITE = HERE.parents[2]
sys.path.insert(0, str(SITE.parent / "projects/nuclear-emulators/src"))

from nuclear_emulators.core import dbmm  # noqa: E402
from nuclear_emulators.core.potentials import (  # noqa: E402
    build_channels,
    ls_coupling,
    thomas_so,
    woods_saxon,
    woods_saxon_surface,
)
from nuclear_emulators.core.rbm import (  # noqa: E402
    RBMEmulator,
    boundary_rows,
    latin_hypercube,
    project_potential,
    project_source,
)
from nuclear_emulators.pipeline.presets import preset_p40Ca_ch89  # noqa: E402
from nuclear_emulators.pipeline.systems import SYSTEMS  # noqa: E402

OUT = SITE / "public/emulator/emulator.json"
SYS = SYSTEMS["p40Ca"]
N, R, E = SYS.N, SYS.R, SYS.E_demo
L_MAX = 24          # |S_l - 1| < 1e-9 beyond, over the whole box (checked below)
N_TRAIN = 24        # snapshots per partial wave
EPS = 1e-11         # POD energy tolerance
ANGLES = np.linspace(5.0, 175.0, 171)  # degrees

# CH89 geometry for A = 40, as in preset_p40Ca_ch89 (shapes only: depths are theta, Vso fixed)
A13 = 40 ** (1 / 3)
RV, RW, RSO = 1.250 * A13 - 0.225, 1.33 * A13 - 0.42, 1.34 * A13 - 1.2
A0, AW, ASO, VSO = 0.690, 0.69, 0.63, 5.9

_, MODEL, THETA_C, BOUNDS = preset_p40Ca_ch89()


def b64(a):
    """Little-endian float64, base64: complex arrays as interleaved (re, im)."""
    a = np.ascontiguousarray(a)
    if np.iscomplexobj(a):
        a = np.stack([a.real, a.imag], axis=-1)
    return base64.b64encode(np.asarray(a, dtype="<f8").tobytes()).decode()


def channel(l, j):
    chans, _ = build_channels(A1=1, A2=40, z1z2=20, R_coulomb=1.238 * A13 + 0.116,
                              level_specs=[dict(l=l, s=0.5, j=j)])
    return chans[0]


def dcs(S_by_lj, k, eta, sigma):
    """dsigma/dOmega [fm^2/sr], spin 1/2 on spin 0: f = f_C + sum_l e^{2i sigma_l}((l+1)(S+ - 1)
    + l(S- - 1)) P_l / 2ik, g = sum_l e^{2i sigma_l}(S- - S+) P_l^1 / 2ik. The DBMM S is the
    nuclear S (relative to Coulomb: -> 1 at large l), so the Coulomb phase multiplies (S - 1).
    (Not dbmm.differential_cross_section, which subtracts e^{2i sigma_l} instead: divergent
    in l when eta != 0.)"""
    t = np.radians(ANGLES)
    x = np.cos(t)
    f = dbmm._coulomb_point_amplitude(k, eta, t, sigma[0]).astype(complex)
    g = np.zeros_like(f)
    for l in range(L_MAX + 1):
        e = np.exp(2j * sigma[l]) / (2j * k)
        Sp = S_by_lj[(l, l + 0.5)]
        Sm = S_by_lj.get((l, l - 0.5), Sp)
        f += e * ((l + 1) * (Sp - 1) + l * (Sm - 1)) * dbmm._std_legendre(l, x)
        g += e * (Sm - Sp) * dbmm._assoc_legendre1(l, x)
    return np.abs(f) ** 2 + np.abs(g) ** 2


def main():
    theta_train = latin_hypercube(N_TRAIN, BOUNDS, seed=3)
    theta_test = latin_hypercube(40, BOUNDS, seed=11)

    shapes = None
    waves, S_emu_c, S_fom_c, S_test = [], {}, {}, []
    worst_emu, worst_tail = 0.0, 0.0
    for l in range(L_MAX + 1):
        for j in ([l + 0.5, l - 0.5] if l > 0 else [0.5]):
            ch = channel(l, j)
            solver = dbmm.DBMMSolver(N, R, [ch], *MODEL(THETA_C))
            emu = RBMEmulator(solver, E).fit(MODEL, theta_train, eps_tol=EPS)
            r = solver.r
            k, eta = dbmm._channel_kinematics(ch, E)
            ls = ls_coupling(l, j, 0.5)
            # unit-depth shapes, the sign the preset gives them: V = sum_k theta_k u_k + u_so
            u = np.array([-woods_saxon(r, RV, A0),
                          -1j * woods_saxon_surface(r, RW, AW),
                          -1j * woods_saxon(r, RW, AW)], dtype=complex)
            u_so = (-VSO * ls * thomas_so(r, RSO, ASO)).astype(complex)
            if shapes is None:
                shapes = dict(u=u, so=thomas_so(r, RSO, ASO), r=r)

            Xr = emu.X_r
            sq, op, F, Vsc = emu._sq, emu._open, emu._F, emu._Vsc
            zero = np.zeros_like(Vsc)
            P = [project_potential(Xr, uk[None, :], None, N, 1) for uk in u]
            Pso = project_potential(Xr, u_so[None, :], None, N, 1)
            s = [project_source(Xr, uk[None, :], None, N, 1, sq, op, F, zero)[:, 0] for uk in u]
            s0 = project_source(Xr, u_so[None, :], None, N, 1, sq, op, F, Vsc)[:, 0]
            g = boundary_rows(Xr, solver)[0]
            Hp, _ = dbmm._coulomb_boundary_cached(l, round(float(eta), 12), round(float(k * R), 12))
            c = 2j / (np.sqrt(R) * Hp)            # S = 1 + c g.alpha  (one channel: v_a/v_b = 1)

            def S_emu(th):
                A = emu.K_r + sum(t * Pk for t, Pk in zip(th, P)) + Pso
                b = s0 + sum(t * sk for t, sk in zip(th, s))
                return 1 + c * (g @ np.linalg.solve(A, b))

            # the recombination is the package's emulator, and close to its solver
            for th in theta_test[:8]:
                ref = emu.predict(th)[0, 0]
                assert abs(S_emu(th) - ref) < 1e-10, (l, j, abs(S_emu(th) - ref))
                solver.set_potential(*MODEL(th))
                worst_emu = max(worst_emu, abs(ref - solver.solve(E)[0, 0]))
            sig = dbmm._coulomb_phase_shift_cached(l, round(float(eta), 12))
            if l == L_MAX:
                for th in theta_test:
                    worst_tail = max(worst_tail, abs(S_emu(th) - 1))

            solver.set_potential(*MODEL(THETA_C))
            S_fom_c[(l, j)] = solver.solve(E)[0, 0]
            S_emu_c[(l, j)] = S_emu(THETA_C)
            S_test.append([S_emu(th) for th in theta_test[:3]])

            K = emu.K
            waves.append(dict(
                l=l, j=j, nb=int(Xr.shape[1]), sigma=sig, c=[c.real, c.imag],
                Kr=b64(emu.K_r), P=[b64(p) for p in P], Pso=b64(Pso), s=[b64(x) for x in s],
                s0=b64(s0), g=b64(g),
                # full order: K's interior diagonal (centrifugal + Coulomb - E) and boundary row;
                # the kinetic block is common (pref T'), Vsc and F enter the source
                kdiag=b64(np.real(np.diag(K)[:N - 1] - np.diag(dbmm._kinetic_matrix_dimless(N))[:N - 1] * solver.pref[0])),
                brow=b64(K[N - 1]), F=b64(F[0]), vsc=b64(Vsc[0]), ls=ls,
            ))
            assert np.allclose(np.imag(np.diag(K)[:N - 1]), 0)

    assert worst_tail < 1e-9, worst_tail
    k, eta = dbmm._channel_kinematics(channel(0, 0.5), E)
    sigmas = [w["sigma"] for w in waves if w["j"] == w["l"] + 0.5]
    d_fom, d_emu = dcs(S_fom_c, k, eta, sigmas), dcs(S_emu_c, k, eta, sigmas)
    sigma0 = sigmas[0]
    ruth = np.abs(dbmm._coulomb_point_amplitude(k, eta, np.radians(ANGLES), sigma0)) ** 2

    ch0 = channel(0, 0.5)
    T = dbmm._kinetic_matrix_dimless(N) * (dbmm.HBARC ** 2 / (2 * ch0["mu"] * R ** 2))
    out = dict(
        system="p+40Ca", potential="CH89 (Varner et al. 1991)", E=E, N=N, R=R, k=k, eta=eta,
        sigma0=sigma0, angles=ANGLES.tolist(), lmax=L_MAX, n_train=N_TRAIN, eps=EPS,
        theta=dict(names=["V0", "Ws", "Wv"], center=THETA_C.tolist(), bounds=BOUNDS.tolist()),
        T=b64(T[:N - 1]), fj1=b64(dbmm._boundary_values(N)[0]), sq=b64(np.sqrt(R * dbmm._gl_mesh(N, R)[1])),
        u=b64(shapes["u"]), uso=b64(-VSO * shapes["so"]), waves=waves,
        check=dict(theta=THETA_C.tolist(), dcs_fom=d_fom.tolist(), dcs_emu=d_emu.tolist(),
                   ruth=ruth.tolist(), test_theta=theta_test[:3].tolist(),
                   test_S0=[[z.real, z.imag] for z in S_test[0]]),
    )
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    nbs = [w["nb"] for w in waves]
    print(f"{len(waves)} partial waves, nb {min(nbs)}-{max(nbs)}, "
          f"max |S_emu - S_fom| {worst_emu:.1e} on test points, tail {worst_tail:.1e}, "
          f"max rel. dcs error at centre {np.max(np.abs(d_emu / d_fom - 1)):.1e}, "
          f"{OUT.stat().st_size / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
