#!/usr/bin/env python3
"""Regenerate every Meetly icon and splash from one vector source.

Source of truth: assets/logo.svg
  - one square canvas, 1024x1024
  - <g id="plate"> is the background tile, <g id="mark"> is the artwork
  - the pipeline hides the plate for layers that need the mark alone

Rendering is done by headless Chrome: it antialiases curves properly and keeps
the aspect ratio at every size. ImageMagick's resampler left dark fringes and
comb-like teeth along the strokes, which is what showed up as hatching on a
phone at launcher size.

Run: npm run icons
"""
import base64, os, re, subprocess, sys, tempfile, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

PLATE = "#0F8A85"        # the mark's own tile colour
DARK = "#0e1514"         # app background, used for splash screens
CHROME = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
if not CHROME:
    sys.exit("google-chrome not found")

SRC = "assets/logo.svg"
if not os.path.exists(SRC):
    sys.exit("missing assets/logo.svg")

TMP = tempfile.mkdtemp()

def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"{args[0]} failed: {r.stderr[-400:]}")
    return r.stdout

svg = open(SRC, encoding="utf-8").read()
vm = re.search(r'viewBox="([\d.\- ]+)"', svg)
vx, vy, vw, vh = (float(v) for v in vm.group(1).split()) if vm else (0, 0, 1024, 1024)
inner = re.sub(r"^.*?<svg[^>]*>", "", svg, flags=re.S)
inner = re.sub(r"</svg>\s*$", "", inner, flags=re.S)
HIDE_PLATE = "<style>#plate{display:none}</style>"

def page(body, size, bg=None):
    page_bg = bg or "transparent"
    return f"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:{page_bg};width:{size}px;height:{size}px;overflow:hidden}}
.wrap{{width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center}}
.mark{{display:block}}
</style></head><body><div class="wrap">{body}</div></body></html>"""

def shot(html, size, out, bg=None):
    p = os.path.join(TMP, "page.html")
    open(p, "w", encoding="utf-8").write(html)
    args = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
            "--force-device-scale-factor=1", f"--window-size={size},{size}",
            f"--screenshot={out}", "file://" + p]
    if not bg:
        args.insert(-1, "--default-background-color=00000000")
    run(*args)

# --- measure the mark's ink (plate hidden) so margins are exact --------------
probe = os.path.join(TMP, "probe.png")
shot(page(f'<svg width="1024" height="1024" viewBox="{vx} {vy} {vw} {vh}">{HIDE_PLATE}{inner}</svg>', 1024), 1024, probe)
bb = run("magick", probe, "-format", "%@", "info:").strip()
m = re.match(r"(\d+)x(\d+)\+(\d+)\+(\d+)", bb)
if not m:
    sys.exit(f"could not measure the mark: {bb!r}")
iw, ih, ix, iy = (int(v) for v in m.groups())
FX, FY, FW, FH = ix / 1024, iy / 1024, iw / 1024, ih / 1024
print(f"mark ink {iw}x{ih} at {ix},{iy} of 1024 ({FW:.2f}x{FH:.2f})")

def tile(size, out):
    """The finished tile: rounded plate plus artwork, transparent outside the corners."""
    body = f'<svg class="mark" width="{size}" height="{size}" viewBox="{vx} {vy} {vw} {vh}">{inner}</svg>'
    shot(page(body, size), size, out)
    print(f"  {out}  {size}x{size}  tile")

def mark(size, fill, out, bg=None):
    """Artwork alone, scaled to `fill` of the canvas with its aspect ratio kept."""
    view = f"{FX:.4f} {FY:.4f} {FW:.4f} {FH:.4f}"
    body = (f'<svg class="mark" width="{size*fill:.2f}" height="{size*fill:.2f}" '
            f'viewBox="{view}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">'
            f'{HIDE_PLATE}<svg x="0" y="0" width="1" height="1" viewBox="{vx} {vy} {vw} {vh}" '
            f'preserveAspectRatio="xMidYMid meet">{inner}</svg></svg>')
    shot(page(body, size, bg), size, out, bg)
    print(f"  {out}  {size}x{size}  mark {fill:.0%}{' on ' + bg if bg else ''}")

os.makedirs("public", exist_ok=True)

# --- web / PWA ---------------------------------------------------------------
tile(192, "public/icon-192.png")
tile(512, "public/icon-512.png")
# maskable: the launcher may crop to a circle, so the artwork sits inside the safe zone
mark(512, 0.56, "public/icon-maskable-512.png", PLATE)
# apple touch: full bleed plate, iOS paints transparency black
mark(180, 0.56, "public/apple-touch-icon.png", PLATE)
# favicons, all from the same vector
tile(16, "public/favicon-16.png")
tile(32, "public/favicon-32.png")
tile(48, "public/favicon-48.png")
run("magick", "public/favicon-16.png", "public/favicon-32.png", "public/favicon-48.png", "public/favicon.ico")
print("  public/favicon.ico  16, 32, 48")

# --- Android launcher --------------------------------------------------------
# Adaptive foreground: only the inner 66dp of the 108dp canvas is guaranteed visible.
for d, s in [("mdpi", 108), ("hdpi", 162), ("xhdpi", 216), ("xxhdpi", 324), ("xxxhdpi", 432)]:
    mark(s, 0.44, f"android/app/src/main/res/mipmap-{d}/ic_launcher_foreground.png")
# Legacy square and round launcher icons: the finished tile.
for d, s in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    p = f"android/app/src/main/res/mipmap-{d}/ic_launcher.png"
    tile(s, p)
    run("magick", p,
        "(", "-size", f"{s}x{s}", "xc:none", "-fill", "white",
        "-draw", f"circle {s//2},{s//2} {s//2},0", ")",
        "-alpha", "off", "-compose", "CopyOpacity", "-composite",
        f"PNG32:android/app/src/main/res/mipmap-{d}/ic_launcher_round.png")

# --- splash screens ----------------------------------------------------------
splashes = run("find", "android/app/src/main/res", "-name", "splash.png").split()
for f in splashes:
    dims = run("magick", "identify", "-format", "%w %h", f).split()
    w, h = int(dims[0]), int(dims[1])
    p = os.path.join(TMP, "page.html")
    open(p, "w", encoding="utf-8").write(f"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:{DARK};width:{w}px;height:{h}px;overflow:hidden}}
.wrap{{width:{w}px;height:{h}px;display:flex;align-items:center;justify-content:center}}
</style></head><body><div class="wrap"><svg width="{min(w,h)*0.28:.2f}" height="{min(w,h)*0.28:.2f}" viewBox="{FX:.4f} {FY:.4f} {FW:.4f} {FH:.4f}" preserveAspectRatio="xMidYMid meet">{HIDE_PLATE}<svg x="0" y="0" width="1" height="1" viewBox="{vx} {vy} {vw} {vh}" preserveAspectRatio="xMidYMid meet">{inner}</svg></svg></div></body></html>""")
    run(CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
        "--force-device-scale-factor=1", f"--window-size={w},{h}", f"--screenshot={f}", "file://" + p)
    print(f"  {f}  {w}x{h}  splash")

# --- favicon.svg is the source vector itself, so it can never drift ----------
shutil.copyfile(SRC, "public/favicon.svg")
print(f"  public/favicon.svg  copied from {SRC}")

shutil.rmtree(TMP, ignore_errors=True)
print(f"icons regenerated from {SRC}")
