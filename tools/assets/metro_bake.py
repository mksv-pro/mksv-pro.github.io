"""The metro page's picture (metro/): the ghost station rendered once, in headless Firefox, by the
ray-marching shader in metro_scene.js, so that the visitor's graphics card draws nothing.

  uv run python site/tools/assets/metro_bake.py      (from EnvS/; needs firefox on the PATH)

A small server hands Firefox metro_bake.html (and the shader); the page averages its samples, then posts
the picture and where each live surface lands in it (the Minitel's screen, the racks' fronts, the poster
screens, the plate and the signs: four corners each, as fractions of the picture). Written:
public/metro/station-1920.webp, station-1280.webp, station.json (metro/metro.js lays its overlays on
those corners) and mask-*.png (where each is seen: the overlay is cut to it, what stands in front stays). A slow machine: allow a minute.
"""
import base64
import http.server
import io
import json
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public" / "metro"
TIMEOUT = 300  # s

done = threading.Event()
result = {}


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        files = {"/": "metro_bake.html", "/__scene.js": "metro_scene.js"}
        if self.path == "/__hold":  # (holds Firefox's load event, hence its screenshot and exit, until the picture is in)
            done.wait(TIMEOUT)
            self.send_response(204)
            self.end_headers()
            return
        name = files.get(self.path)
        if not name:
            self.send_response(404)
            self.end_headers()
            return
        body = (HERE / name).read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript" if name.endswith(".js") else "text/html")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        result.update(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        self.send_response(204)
        self.end_headers()
        done.set()


def main():
    if not shutil.which("firefox"):
        sys.exit("metro_bake: firefox is not on the PATH")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    with tempfile.TemporaryDirectory() as prof, tempfile.TemporaryDirectory() as shots:
        (Path(prof) / "user.js").write_text('user_pref("webgl.force-enabled", true);\n')
        subprocess.run(["firefox", "--headless", "--no-remote", "--profile", prof, "--window-size=1280,720",
                        "--screenshot", str(Path(shots) / "x.png"), url], timeout=TIMEOUT + 30,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    server.shutdown()
    if "error" in result or "png" not in result:
        sys.exit(f"metro_bake: no picture ({result.get('error', 'timed out')})")
    img = Image.open(io.BytesIO(base64.b64decode(result["png"].split(",", 1)[1]))).convert("RGB")
    OUT.mkdir(parents=True, exist_ok=True)
    for w in (1920, 1280):
        img.resize((w, round(img.height * w / img.width)), Image.LANCZOS).save(OUT / f"station-{w}.webp", quality=84, method=6)
    for name, url in result.get("masks", {}).items():  # (white where the surface is seen, as alpha, softened a pixel)
        m = Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("L").point(lambda v: 255 if v > 127 else 0)
        m = m.filter(ImageFilter.GaussianBlur(0.7))
        rgba = Image.new("RGBA", m.size, (255, 255, 255, 0)); rgba.putalpha(m)
        rgba.save(OUT / f"mask-{name}.png", optimize=True)
    (OUT / "station.json").write_text(json.dumps(result["view"], separators=(",", ":")) + "\n")
    if result.get("lost") or result.get("err"):
        print(f"  warning: WebGL error {result.get('err')} (context lost: {result.get('lost')}); the picture may be black")
    print(f"  station-1920.webp, station-1280.webp, station.json ({img.width} x {img.height} rendered)")


if __name__ == "__main__":
    main()
