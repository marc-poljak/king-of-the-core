"""Turns one model answer (Markdown on stdin) into provenance and warrior files, unedited.

Never overwrites existing files. Add the new programs to warriors/authors.json afterwards.
Usage: python3 scripts/import.py <model-slug> "<note>" < answer.md
"""
import pathlib
import re
import sys

if len(sys.argv) != 3:
    sys.exit(__doc__)
slug, note = sys.argv[1:]
if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
    sys.exit("model-slug may only contain a-z, 0-9 and single hyphens")
answer = sys.stdin.read().strip()
blocks = re.findall(r"^```[^\n]*\n(.*?)^```", answer, re.S | re.M)
if len(blocks) != 2:
    sys.exit(f"expected 2 code blocks, found {len(blocks)}")

root = pathlib.Path(__file__).resolve().parent.parent
files = {root / "provenance" / f"{slug}.md": f"{note}\n\n{answer}\n"}
for block in blocks:
    name = re.search(r"^\s*;\s*name\s+(.+)$", block, re.M | re.I)
    title = re.sub(r"[^a-z0-9]+", "-", name.group(1).lower()).strip("-") if name else ""
    path = root / "warriors" / f"{slug}-{title or 'unnamed'}.red"
    if path in files:
        sys.exit(f"both programs would be saved as {path.name}")
    files[path] = block

# Check everything first, so a failed import leaves nothing behind.
for path in files:
    if path.exists():
        sys.exit(f"{path} already exists")
for path, text in files.items():
    path.write_text(text)
    print(path)
