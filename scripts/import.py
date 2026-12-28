"""Turns one model answer (Markdown on stdin) into provenance and warrior files, unedited.

Usage: python3 scripts/import.py <model-slug> "<note>" < answer.md
"""
import pathlib
import re
import sys

slug, note = sys.argv[1:3]
answer = sys.stdin.read().strip()
blocks = re.findall(r"^```[^\n]*\n(.*?)^```", answer, re.S | re.M)
if len(blocks) != 2:
    sys.exit(f"expected 2 code blocks, found {len(blocks)}")
root = pathlib.Path(__file__).resolve().parent.parent
(root / "provenance" / f"{slug}.md").write_text(f"{note}\n\n{answer}\n")
for block in blocks:
    name = re.search(r"^\s*;\s*name\s+(.+)$", block, re.M | re.I)
    title = re.sub(r"[^a-z0-9]+", "-", name.group(1).lower()).strip("-") if name else "unnamed"
    path = root / "warriors" / f"{slug}-{title}.red"
    path.write_text(block)
    print(path)
