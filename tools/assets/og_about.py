"""The About page's link preview (assets/img/og-about.png, 1200 x 630): the page's own banner, its name and role, and
what is sought (site.toml, [internship]), photographed by headless Chrome.

  python3 tools/assets/og_about.py        (needs google-chrome-stable)
"""
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools/build"))
from build import DATA, sought_fields, when  # noqa: E402

OUT = ROOT / "public/assets/img/og-about.png"; F = (ROOT / "public/assets/fonts").as_uri(); s, i = DATA["site"], DATA["internship"]
PAGE = f"""<!doctype html><meta charset="utf-8"><style>
@font-face {{ font-family: L; font-weight: 300; src: url({F}/Lato-Light.woff2); }} @font-face {{ font-family: L; src: url({F}/Lato-Regular.woff2); }}
* {{ margin: 0; }} .banner {{ position: relative; width: 1200px; height: 630px; overflow: hidden; background: #2c3a55; color: #fff; font: 400 34px/1.4 L; }}
canvas {{ position: absolute; inset: 0; width: 100%; height: 100%; }} main {{ position: absolute; left: 90px; right: 90px; top: 50%; transform: translateY(-50%); }}
h1 {{ font: 300 104px/1.1 L; letter-spacing: .01em; }} .r {{ font-size: 42px; margin: 8px 0 44px; }} ul {{ list-style: none; padding: 34px 0 0; border-top: 2px solid rgb(255 255 255 / .35); }} .d {{ opacity: .8; }}
</style><div class="banner"><canvas></canvas><main><h1>{s["name"]}</h1><p class="r">{s["role"]}</p>
<ul>{"".join(f'<li>{p["kind"]} <span class="d">from {when(p["from"])}</span></li>' for p in i["posts"])}<li class="d">in {sought_fields(i)}</li></ul></main></div>
<script src="{(ROOT / "public/about/field.js").as_uri()}"></script>"""

with tempfile.TemporaryDirectory() as d:
    (Path(d) / "og.html").write_text(PAGE)
    subprocess.run(["google-chrome-stable", "--headless", "--allow-file-access-from-files", f"--user-data-dir={d}/p", "--hide-scrollbars", "--window-size=1200,630",
                    "--virtual-time-budget=3000", f"--screenshot={OUT}", (Path(d) / "og.html").as_uri()], stderr=subprocess.DEVNULL, check=True)
print(OUT.relative_to(ROOT), OUT.stat().st_size // 1024, "kB")
