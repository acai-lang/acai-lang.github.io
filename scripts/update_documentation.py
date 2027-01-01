#!/usr/bin/env python3
"""Mirror Acai Markdown documentation into a static-site catalogue."""

import json
import os
import pathlib
import re
import tempfile
import urllib.error
import urllib.parse
import urllib.request


API_URL = "https://api.github.com/repos/acai-lang/acai-language/git/trees/main?recursive=1"
RAW_ROOT = "https://raw.githubusercontent.com/acai-lang/acai-language/main/"
REPOSITORY = pathlib.Path(__file__).resolve().parent.parent
OUTPUT = REPOSITORY / "documentation.json"


def request(url, token=None):
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "acai-documentation-mirror"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"GitHub returned HTTP {error.code} for {url}: {details}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"Could not reach {url}: {error.reason}") from error


def category_for(path):
    parts = path.split("/")
    return parts[1] if len(parts) > 2 else "overview"


def main():
    token = os.environ.get("GITHUB_TOKEN")
    if not token:
        raise RuntimeError("Set GITHUB_TOKEN to a token that can read the public Acai repository")

    tree = json.loads(request(API_URL, token))
    paths = sorted(
        item["path"]
        for item in tree["tree"]
        if item["type"] == "blob" and item["path"].startswith("docs/") and item["path"].lower().endswith(".md")
    )
    documents = []
    for path in paths:
        content = request(f"{RAW_ROOT}{urllib.parse.quote(path, safe='/')}").decode("utf-8")
        heading = re.search(r"^#\s+(.+?)\s*#*\s*$", content, re.MULTILINE)
        documents.append({
            "path": path,
            "category": category_for(path),
            "title": heading.group(1).strip() if heading else pathlib.PurePosixPath(path).stem,
            "content": content,
        })

    catalogue = json.dumps(
        {"repository": "acai-lang/acai-language", "branch": "main", "documents": documents},
        ensure_ascii=False,
        indent=2,
    ) + "\n"
    if OUTPUT.exists() and OUTPUT.read_text(encoding="utf-8") == catalogue:
        print(f"Documentation catalogue is current ({len(documents)} pages).")
        return

    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False) as temporary:
        temporary.write(catalogue)
        temporary_path = pathlib.Path(temporary.name)
    temporary_path.replace(OUTPUT)
    print(f"Updated documentation catalogue ({len(documents)} pages).")


if __name__ == "__main__":
    main()
