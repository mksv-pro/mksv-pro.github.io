"""Siege's balance, measured: bots against bots on a map, run ahead without drawing (Siege.sim) in headless Chrome;
per round the winner and why, where each side died, the first death, the plant site and time, and where the attackers
stood when the time ran out. JSON on stdout, then a summary on stderr.

    python3 site/tools/build/siege_balance.py castle|abbey [rounds=60]
"""
import http.server
import json
import subprocess
import sys
import tempfile
import threading

sys.path.insert(0, str(__import__("pathlib").Path(__file__).resolve().parent))
import smoke

smoke.HOLD_S = 800
smoke.CASES.clear()
MAP, N = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 60
STEPS = r"""
await wait(3000); const g = Siege.debug(); const M = g.map; const p = g.player; p.isBot = true; p.controlled = false; g.paused = false;
const st = { idle: {}, rounds: [], deaths: {}, kills: {}, plants: {}, first: [], t: [] }; let alive = new Map(g.actors.map((a) => [a, a.alive])); let r0 = g.round; let firstDone = false; let tStart = g.now;
const zone = (x, y) => M.zoneAt(Math.floor(x), Math.floor(y)) || '?';
for (let k = 0; k < %N% * 140 * 4 && st.rounds.length < %N%; k += 1) {
  Siege.sim(0.25); if (g.matchOver) { g.matchOver = null; g.score = { def: 0, att: 0 }; }
  if (g.phase !== 'buy') g.actors.forEach((a) => { const was = alive.get(a); if (was && !a.alive) { const z = a.team + ':' + zone(a.x, a.y); st.deaths[z] = (st.deaths[z] || 0) + 1;
    if (!firstDone) { firstDone = true; st.first.push([a.team, zone(a.x, a.y), +(g.now - tStart).toFixed(1)]); } } alive.set(a, a.alive); });
  if (g.keg.planted && !st._pl) { st._pl = 1; const s = zone(g.keg.x, g.keg.y); st.plants[s] = (st.plants[s] || 0) + 1; st.t.push(+(g.now - tStart).toFixed(1)); }
  if (g.phase === 'over' && !st._idle) { st._idle = 1; const h = g.history[g.history.length - 1]; if (h.why === 'time') g.actors.forEach((a) => { if (a.alive && a.team === 'att') { const z = zone(a.x, a.y); st.idle[z] = (st.idle[z] || 0) + 1; } }); }
  if (g.round !== r0) { st._idle = 0; const h = g.history[g.history.length - 1]; st.rounds.push(h.winner + ':' + h.why); r0 = g.round; firstDone = false; st._pl = 0; tStart = g.now; alive = new Map(g.actors.map((a) => [a, a.alive])); }
}
delete st._pl; delete st._idle; errs.push('STATS' + JSON.stringify(st));
""".replace("%N%", str(N))
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), smoke.Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
name = "bal_" + MAP
smoke.CASES[name] = ("", (800, 450), STEPS, "true"); srv.case = name
with tempfile.TemporaryDirectory() as prof:
    subprocess.run(["google-chrome-stable", "--headless=new", "--no-first-run", f"--user-data-dir={prof}", "--window-size=800,450", "--hide-scrollbars",
                    "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl", f"--screenshot={smoke.OUT}/{name}.png", f"http://127.0.0.1:{srv.server_address[1]}/siege/index.html?glshot&map={MAP}"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=900)
r = smoke.results.get(name) or {}
for e in r.get("errs", []):
    if e.startswith("STATS"):
        print(e[5:])
        st = json.loads(e[5:]); win = {}
        for r in st["rounds"]:
            win[r] = win.get(r, 0) + 1
        att = sum(v for k, v in win.items() if k.startswith("att"))
        print(f"{MAP}: attackers {att}/{len(st['rounds'])}", win, file=sys.stderr)
        print("deaths", sorted(st["deaths"].items(), key=lambda kv: -kv[1])[:10], file=sys.stderr)
    else:
        print("ERR", e[:300], file=sys.stderr)
srv.shutdown()
