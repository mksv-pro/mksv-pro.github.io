"""The site's link preview (assets/img/og-home.jpg, 1200 x 630): the front page's first screen, its menu and captions
hidden, its name enlarged, photographed by headless Chrome.

  uv run python site/tools/assets/og_home.py        (from EnvS/; needs google-chrome-stable, Pillow)

Previews are cached by image address: after a visible change, rename the file (here and in build.py).
"""
import functools
import http.server
import subprocess
import tempfile
import threading
from pathlib import Path

from PIL import Image

PUBLIC = Path(__file__).resolve().parents[2] / "public"
OUT = PUBLIC / "assets/img/og-home.jpg"
CSS = b"""<style>.side, .cap, .down, .rules { display: none !important; }
.top { inset: 0 auto auto 64px !important; height: 530px; padding: 0 !important; flex-direction: column; align-items: flex-start !important; justify-content: center; gap: 26px !important; }
.mark img { width: 120px !important; height: 120px !important; } h1 { font-size: 92px !important; }
.hero { padding: 0 0 48px 66px !important; } .subjects { font-size: 19px !important; } .subjects span { display: block; }</style></head>"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        if self.path != "/":
            return super().do_GET()
        page = (PUBLIC / "index.html").read_bytes().replace(b"</head>", CSS, 1)
        self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers()
        self.wfile.write(page)


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(PUBLIC)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
    shot = Path(d) / "og.png"  # (reduced motion: no film, the painting at once)
    subprocess.run(["google-chrome-stable", "--headless", f"--user-data-dir={d}/p", "--hide-scrollbars", "--window-size=1200,630", "--enable-unsafe-swiftshader",
                    "--force-prefers-reduced-motion", "--timeout=9000", f"--screenshot={shot}", f"http://127.0.0.1:{srv.server_address[1]}/"], stderr=subprocess.DEVNULL, timeout=90, check=True)
    Image.open(shot).convert("RGB").save(OUT, quality=88, optimize=True)
srv.shutdown()
print(OUT.name, Image.open(OUT).size, OUT.stat().st_size // 1024, "kB")
