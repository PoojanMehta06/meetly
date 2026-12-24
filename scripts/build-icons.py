#!/usr/bin/env python3
"""Regenerate every icon Meetly ships from one clean source mark.

Source of truth: assets/logo.svg (preferred) or assets/logo.png
  - square, transparent background, the mark centred, about 1024x1024
  - the script trims to the mark's own ink and re-centres it, so the padding
    baked into the source does not matter
  - no background plate, grid or texture: those are drawn here, per target

Rendering is done by headless Chrome, which antialiases the curves properly.
ImageMagick's resampler left dark fringes and comb-like teeth along the
strokes, which is what showed up as hatching on the phone.

Run: npm run icons
"""
import base64, os, re, subprocess, sys, tempfile, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

BG = "#0e1514"          # plate behind the mark where the platform needs one
CHROME = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser")
if not CHROME:
    sys.exit("google-chrome not found")

SRC = "assets/logo.svg" if os.path.exists("assets/logo.svg") else "assets/logo.png"
if not os.path.exists(SRC):
    sys.exit("missing assets/logo.svg or assets/logo.png")

TMP = tempfile.mkdtemp()
def run(*args):
    r = subprocess.run(args, capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit(f"{args[0]} failed: {r.stderr[-400:]}")
    return r.stdout

# --- measure the ink of the source (normalised 0..1 of its square canvas) -----
probe = os.path.join(TMP, "probe.png")
run(CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
    "--force-device-scale-factor=1", "--window-size=1024,1024",
    "--default-background-color=00000000", f"--screenshot={probe}", "file://" + os.path.abspath(SRC))
bb = run("magick", probe, "-format", "%@", "info:").strip()
m = re.match(r"(\d+)x(\d+)\+(\d+)\+(\d+)", bb)
if not m:
    sys.exit(f"could not measure the mark: {bb!r}")
iw, ih, ix, iy = (int(v) for v in m.groups())
FX, FY, FW, FH = ix / 1024, iy / 1024, iw / 1024, ih / 1024
print(f"source ink {iw}x{ih} at {ix},{iy} of 1024  ({FW:.2f}x{FH:.2f})")

# --- build the artwork that goes inside every page ---------------------------
if SRC.endswith(".svg"):
    svg = open(SRC, encoding="utf-8").read()
    inner = re.sub(r"^.*?<svg[^>]*>", "", svg, flags=re.S)
    inner = re.sub(r"</svg>\s*$", "", inner, flags=re.S)
    # the source's own coordinate space is kept; the outer viewBox crops to the ink
    vm = re.search(r'viewBox="([\d.\- ]+)"', svg)
    vx, vy, vw, vh = (float(v) for v in vm.group(1).split()) if vm else (0, 0, 64, 64)
    art = (f'<svg x="0" y="0" width="1" height="1" viewBox="{vx} {vy} {vw} {vh}" '
           f'preserveAspectRatio="xMidYMid meet" overflow="visible">{inner}</svg>')
    # the inner svg maps the source viewBox into a 1x1 box, so the outer
    # viewBox is the ink rect in those same normalised units
    view = f"{FX:.4f} {FY:.4f} {FW:.4f} {FH:.4f}"
else:
    b64 = base64.b64encode(open(SRC, "rb").read()).decode()
    art = f'<image x="0" y="0" width="1" height="1" href="data:image/png;base64,{b64}"/>'
    view = f"{FX:.4f} {FY:.4f} {FW:.4f} {FH:.4f}"

def render(size, fill, out, bg=None):
    """fill = fraction of the canvas the visible mark occupies; aspect always kept."""
    page_bg = bg or "transparent"
    html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:{page_bg};width:{size}px;height:{size}px;overflow:hidden}}
.wrap{{width:{size}px;height:{size}px;display:flex;align-items:center;justify-content:center}}
.mark{{width:{fill*100:.4f}%;height:{fill*100:.4f}%;display:block}}
</style></head><body><div class="wrap">
<svg class="mark" viewBox="{view}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">{art}</svg>
</div></body></html>"""
    page = os.path.join(TMP, "page.html")
    open(page, "w", encoding="utf-8").write(html)
    args = [CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-sandbox",
            "--force-device-scale-factor=1", f"--window-size={size},{size}",
            f"--screenshot={out}", "file://" + page]
    if not bg:
        args.insert(-1, "--default-background-color=00000000")
    run(*args)
    print(f"  {out}  {size}x{size}  mark {fill:.0%}")

os.makedirs("public", exist_ok=True)

# web / PWA: transparent, mark inside the standard safe margin
render(192, 0.82, "public/icon-192.png")
render(512, 0.82, "public/icon-512.png")
# maskable: launchers crop to a circle, so the mark stays well inside the safe zone
render(512, 0.66, "public/icon-maskable-512.png")
# apple touch: iOS paints transparency black, so it gets a real plate
render(180, 0.74, "public/apple-touch-icon.png", BG)
# favicon PNG fallback for browsers that ignore the SVG
render(32, 0.82, "public/favicon-32.png")

# android adaptive foreground: only the inner ~66% of the 108dp canvas is visible
for d, s in [("mdpi", 108), ("hdpi", 162), ("xhdpi", 216), ("xxhdpi", 324), ("xxxhdpi", 432)]:
    render(s, 0.54, f"android/app/src/main/res/mipmap-{d}/ic_launcher_foreground.png")

# legacy launcher icons: full-bleed plate, mark at 80%
for d, s in [("mdpi", 48), ("hdpi", 72), ("xhdpi", 96), ("xxhdpi", 144), ("xxxhdpi", 192)]:
    p = f"android/app/src/main/res/mipmap-{d}/ic_launcher.png"
    render(s, 0.80, p, BG)
    run("magick", p,
        "(", "-size", f"{s}x{s}", "xc:none", "-fill", "white",
        "-draw", f"circle {s//2},{s//2} {s//2},0", ")",
        "-alpha", "off", "-compose", "CopyOpacity", "-composite",
        f"PNG32:android/app/src/main/res/mipmap-{d}/ic_launcher_round.png")

shutil.rmtree(TMP, ignore_errors=True)
print(f"icons regenerated from {SRC}")
