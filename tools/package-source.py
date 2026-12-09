"""Build a source-only ZIP without external resources or Git history."""
import argparse
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output', type=Path, required=True)
args = parser.parse_args()
target = args.output.resolve()
if target.exists():
    parser.error('Output already exists; choose a new filename.')
allowed_root = {'.gitignore', 'index.html', 'server.mjs', 'package.json', 'asset-manifest.json', 'tile-detail-index.json', 'package-lock.json'}
allowed_suffixes = {'.js', '.mjs', '.css', '.html', '.py', '.txt'}
files = [p for p in root.iterdir() if p.is_file() and (p.name in allowed_root or p.suffix in {'.md', '.cmd'})]
for folder in ('src', 'tests', 'tools'):
    files.extend(p for p in (root / folder).rglob('*') if p.is_file() and p.suffix in allowed_suffixes and '__pycache__' not in p.parts and not p.is_symlink())
preview = root / 'public' / 'brand-preview.html'
if preview.is_file():
    files.append(preview)
target.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as archive:
    for item in sorted(files):
        if item.is_symlink():
            raise ValueError(f'Symlink not allowed: {item}')
        archive.write(item, 'AED-SkyRescue/' + item.relative_to(root).as_posix())
print(f'{target}: {len(files)} source files, {target.stat().st_size} bytes; external resources excluded.')
