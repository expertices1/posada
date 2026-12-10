"""
Anti-caché para GitHub Pages ("cache busting").

GitHub Pages sirve todo con caché (Cache-Control: max-age=600) y no permite
cambiar esas cabeceras. Este script añade ?v=<huella> a cada referencia
local (CSS, módulos JS, fuentes) para que, cuando algo cambie, el navegador
lo trate como un archivo nuevo y no use la copia vieja.

La huella se calcula sobre el CONTENIDO del proyecto: si nada cambió, la
versión no cambia y los visitantes conservan su caché.

Uso (antes de cada commit/push):
    python tools/stamp-version.py
    python tools/stamp-version.py --check   # falla si falta sellar (útil en hooks)
"""
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
V = r"(?:\?v=[0-9a-f]*)?"

# Archivos que contienen referencias a sellar
HTML = [ROOT / "index.html"]
JS = sorted((ROOT / "js").glob("*.js"))
CSS = sorted((ROOT / "styles").glob("*.css"))

# Archivos cuyo contenido define la versión
CONTENT = HTML + JS + CSS + [ROOT / "config/campaign.js"] + sorted(
    p for p in (ROOT / "assets").rglob("*") if p.is_file()
)

PATTERNS = {
    "html": re.compile(r'((?:href|src)=")((?:styles|js|config|assets)/[^"?#]+)' + V + '"'),
    "js": re.compile(r"((?:from\s+|import\(\s*)')(\.{1,2}/[^'?#]+\.js)" + V + "'"),
    "css": re.compile(r'(url\(")(\.\./assets/[^"?#]+)' + V + r'"\)'),
}
STRIP = re.compile(r"\?v=[0-9a-f]*")


def fingerprint():
    h = hashlib.sha1()
    for p in CONTENT:
        data = p.read_bytes()
        if p.suffix in {".html", ".js", ".css"}:
            text = data.decode("utf-8").replace("\r\n", "\n")
            data = STRIP.sub("", text).encode("utf-8")
        h.update(p.relative_to(ROOT).as_posix().encode())
        h.update(data)
    return h.hexdigest()[:10]


def stamp(path, kind, version):
    text = path.read_text(encoding="utf-8")
    pat = PATTERNS[kind]
    if kind == "css":
        new = pat.sub(lambda m: f'{m.group(1)}{m.group(2)}?v={version}")', text)
    elif kind == "js":
        new = pat.sub(lambda m: f"{m.group(1)}{m.group(2)}?v={version}'", text)
    else:
        new = pat.sub(lambda m: f'{m.group(1)}{m.group(2)}?v={version}"', text)
    return text, new


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    check = "--check" in sys.argv
    version = fingerprint()
    changed = []
    for kind, files in (("html", HTML), ("js", JS), ("css", CSS)):
        for p in files:
            old, new = stamp(p, kind, version)
            if old != new:
                changed.append(p.relative_to(ROOT).as_posix())
                if not check:
                    p.write_text(new, encoding="utf-8", newline="\n")
    if check and changed:
        print(f"Falta sellar la versión {version} en: {', '.join(changed)}")
        print("Ejecuta: python tools/stamp-version.py")
        sys.exit(1)
    print(f"versión {version} · {'sin cambios' if not changed else 'actualizados: ' + ', '.join(changed)}")


if __name__ == "__main__":
    main()
