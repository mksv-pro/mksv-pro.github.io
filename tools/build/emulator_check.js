// The emulator page's JS against the Python export (public/emulator/emulator.json `check`):
// dsigma/dOmega at the CH89 centre from the in-page solver and emulator, and both timings.
//   deno run --allow-read tools/build/emulator_check.js
import { load } from "../../public/emulator/model.js";

const data = JSON.parse(await Deno.readTextFile(new URL("../../public/emulator/emulator.json", import.meta.url)));
const m = load(data), c = data.check, th = c.theta;
const worst = (a, ref) => Math.max(...ref.map((r, i) => Math.abs(a[i] / (r / c.ruth[i]) - 1)));
const fom = worst(m.ratio(m.solver(th)), c.dcs_fom), emu = worst(m.ratio(m.emulator(th)), c.dcs_emu);
const time = (f) => { const t0 = performance.now(); let n = 0; while (performance.now() - t0 < 300) { f(th); n++; } return (performance.now() - t0) / n; };
console.log(`solver vs python ${fom.toExponential(1)}, emulator vs python ${emu.toExponential(1)}; ` +
  `solver ${time(m.solver).toFixed(2)} ms, emulator ${time(m.emulator).toFixed(3)} ms`);
if (!(fom < 1e-9 && emu < 1e-9)) Deno.exit(1);
