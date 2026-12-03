"""Create the store/Release ZIP. Run: python scripts/package.py"""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
files = ["manifest.json", "LICENSE", "vendor/jszip.min.js", "vendor/JSZip-LICENSE.md"]
for pattern in ("src/*.js", "src/*.html", "src/*.css", "icons/*.png", "icons/*.svg", "_locales/*/messages.json"):
    files.extend(path.relative_to(ROOT).as_posix() for path in ROOT.glob(pattern))

dest = ROOT / "dist" / "FolioSnip.zip"
dest.parent.mkdir(exist_ok=True)
with ZipFile(dest, "w", compression=ZIP_DEFLATED) as archive:
    for name in sorted(files):
        archive.write(ROOT / name, name)
print(dest)
