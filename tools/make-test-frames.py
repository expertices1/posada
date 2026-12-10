"""
Genera marcos PNG de PRUEBA (con transparencia) para desarrollo y testing.
Herramienta solo de desarrollo: la app publicada no la necesita.

Uso:  python tools/make-test-frames.py
Requiere: Pillow (pip install pillow)

Salida:
  tests/fixtures/frame-portrait916.png -> 1080x1920 (9:16)  (NO toca assets/frames/frame.png)
  tests/fixtures/frame-square.png      -> 1080x1080 (1:1)
  tests/fixtures/frame-landscape.png   -> 1920x1080 (16:9)
  tests/fixtures/frame-portrait45.png  -> 1080x1350 (4:5)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PRIMARY = (255, 90, 54, 255)
CREAM = (246, 241, 232, 255)
INK = (20, 18, 16, 255)


def font(size, bold=True):
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf",
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for c in candidates:
        try:
            return ImageFont.truetype(c, size)
        except OSError:
            continue
    return ImageFont.load_default()


def make(w, h, path):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    u = min(w, h) / 1080  # unidad relativa
    border = int(28 * u)
    band = int(min(h * 0.16, 300 * u))

    # Marco exterior en color principal
    d.rectangle([0, 0, w, h], fill=PRIMARY)
    # Ventana transparente con esquinas redondeadas
    win = [border, border, w - border, h - band]
    d.rounded_rectangle(win, radius=int(36 * u), fill=(0, 0, 0, 0))
    # Línea crema interior
    d.rounded_rectangle(win, radius=int(36 * u), outline=CREAM, width=max(2, int(4 * u)))

    # Banda inferior: título + hashtag
    title_f = font(int(band * 0.34))
    tag_f = font(int(band * 0.16), bold=False)
    cy = h - band / 2
    d.text((w / 2, cy - band * 0.10), "EVENTO 2026", font=title_f, fill=CREAM, anchor="mm")
    d.text((w / 2, cy + band * 0.25), "#MiEvento2026", font=tag_f, fill=INK, anchor="mm")

    # Etiqueta de recurso de prueba (claramente identificada)
    label = "MARCO DE PRUEBA · reemplazar assets/frames/frame.png"
    lf = font(int(22 * u))
    tw = d.textlength(label, font=lf)
    pad = int(14 * u)
    x0 = border + int(24 * u)
    y0 = border + int(24 * u)
    d.rounded_rectangle(
        [x0, y0, x0 + tw + pad * 2, y0 + int(22 * u) + pad * 2],
        radius=int(10 * u), fill=(20, 18, 16, 200)
    )
    d.text((x0 + pad, y0 + pad), label, font=lf, fill=CREAM)

    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, optimize=True)
    print("ok", path.relative_to(ROOT), f"{w}x{h}")


make(1080, 1920, ROOT / "tests/fixtures/frame-portrait916.png")
make(1080, 1080, ROOT / "tests/fixtures/frame-square.png")
make(1920, 1080, ROOT / "tests/fixtures/frame-landscape.png")
make(1080, 1350, ROOT / "tests/fixtures/frame-portrait45.png")
