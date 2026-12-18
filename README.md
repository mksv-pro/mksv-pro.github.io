# mksv-pro.github.io

Personal site. `public/` is what is served; its pages are generated from `src/`.

```
public/   the site: index.html (home), about/ (the plain page), castle/, shinbun/,
          metro/ (the same record, four ways), games/ (siege/), emulator/ (the IJCLab emulator, live),
          cv/ (the PDF), home/, assets/ (assets/js/elsewhere.js: the same place in another version)
src/      page templates and site.toml (all the content)
tools/    build/ (build, check, tests), assets/ (asset generators), data/
tests/    visual references
```

```bash
python3 tools/build/build.py && python3 tools/build/check.py   # rebuild after any edit
python3 tools/build/smoke.py && python3 tools/build/visual.py   # browser tests (Firefox)
deno run --allow-read tools/build/emulator_check.js              # emulator/'s JS against the Python export
python3 -m http.server -d public 8765                            # preview
tools/serve.sh                                                   # rebuild + preview + open the browser
```

`public/emulator/emulator.json` is computed from `projects/nuclear-emulators` (from `EnvS/`):
`uv run python site/tools/assets/emulator_export.py`, then the check above.

Every version marks its entries with `data-spot` keys (tools/build/build.py, `elsewhere`): a link to
another version opens it on the same entry. `404.html` sends a missing path to its version's own
`lost.html` (the castle keeps the dungeon). The newspaper's Japanese fonts are subsets of the
characters its pages use: after changing them, `sh site/tools/assets/shinbun_fonts.sh DIR` (from
`EnvS/`), then build again.

The home page (src/index.html, public/home/front.js, front.css): logo, the frame that opens, the film (30 a
second, with sound); from its explosion the page cuts between the fire, the painting, the simulations and an
engraving, then draws back from the painting to the page (a skip burns the film away instead). The pages are a
column fixed at the left (a bar at the foot on a phone), with the film's button. Behind the page, one WebGL
canvas: Boccioni's *Visioni simultanee*, alive (seen in relief, its strokes running along themselves, passing
into Boccioni's *La citta che sale*, Sant'Elia and Russolo, and into films of the three subjects that also heat
the field); without WebGL, the painting under CSS masks. The film plays once a session (`?film` replays it);
`?glshot` keeps the canvas readable for screenshots. From EnvS/, `uv run --no-sync python site/tools/assets/...`:
`film.py` (the film; `sheet` for a contact sheet; archive films in `site/.film/footage/` and
`site/.film/doc/`; rendered on the Mac with `surmac`; earlier cuts in `site/.film/versions/`), `worlds.py` (the subjects' looped films, `public/home/worlds.*`; sources in
`site/.film/sci/`), `painting.py` (the fusions, the zones, lines of force and depth: `img/fusion.webp`,
`img/maps.webp`; the depth from `site/.film/depth.py`, Depth Anything V2 small), `front_images.py` (the painting,
engravings, plates, previews, grain, the Inter subset). Pictures in `site/.film/art/`; sources and licences:
`public/home/film-credits.txt`, `art-credits.txt`.

`siege/men.bin` is Siege's soldiers, modelled in Blender (headless; the script is the source):
`PATH=/usr/local/bin:/usr/bin:/bin blender -b --factory-startup -P site/tools/assets/siege_men.py` (from `EnvS/`).
Its weapons in the hand, `siege/arms.bin`, the same way from `site/tools/assets/siege_arms.py`.

`metro/` is one picture rendered at build time: `uv run python site/tools/assets/metro_bake.py` (from
`EnvS/`, headless Firefox; the shader is `tools/assets/metro_scene.js`) writes `station-*.webp` and
`station.json`, the corners its live surfaces are laid on (`metro/metro.js`).
