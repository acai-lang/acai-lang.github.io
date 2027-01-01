#!/usr/bin/env python3
"""Mirror versioned playground assemblies from Acai GitHub releases."""

import hashlib
import json
import os
import pathlib
import re
import tempfile
import urllib.error
import urllib.request


API_ROOT = "https://api.github.com/repos/acai-lang/acai-language"
ASSET_NAME = "Acai.Playground.Runtime.dll"
SITE_ROOT = pathlib.Path(__file__).resolve().parent.parent
RUNTIME_ROOT = SITE_ROOT / "playground" / "runtimes"
MAX_ASSET_SIZE = 1_000_000


def request(url, accept):
    headers = {"Accept": accept, "User-Agent": "acai-playground-runtime-sync"}
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        url,
        headers=headers,
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"GitHub returned HTTP {error.code} for {url}: {details}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"Could not reach GitHub for {url}: {error.reason}") from error


def write_if_changed(path, content):
    if path.exists() and path.read_bytes() == content:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="wb", dir=path.parent, delete=False) as temporary:
        temporary.write(content)
        temporary_path = pathlib.Path(temporary.name)
    temporary_path.replace(path)
    return True


def main():
    releases = json.loads(request(f"{API_ROOT}/releases?per_page=100", "application/vnd.github+json"))
    updated = 0
    synced = 0
    for release in releases:
        tag = release["tag_name"]
        if not re.fullmatch(r"[A-Za-z0-9._-]+", tag):
            raise RuntimeError(f"Unexpected release tag format: {tag!r}")
        asset = next((item for item in release["assets"] if item["name"] == ASSET_NAME), None)
        if asset is None:
            continue
        if asset["size"] <= 0 or asset["size"] > MAX_ASSET_SIZE:
            raise RuntimeError(f"Unexpected playground runtime size for {tag}: {asset['size']}")

        content = request(
            f"{API_ROOT}/releases/assets/{asset['id']}",
            "application/octet-stream",
        )
        if len(content) != asset["size"]:
            raise RuntimeError(f"Downloaded an incomplete runtime for {tag}: expected {asset['size']} bytes, received {len(content)}")
        digest = asset.get("digest")
        if digest and digest.startswith("sha256:") and hashlib.sha256(content).hexdigest() != digest.removeprefix("sha256:"):
            raise RuntimeError(f"Runtime checksum mismatch for {tag}")

        destination = RUNTIME_ROOT / tag / ASSET_NAME
        updated += write_if_changed(destination, content)
        synced += 1

    print(f"Synchronized {synced} versioned playground runtimes; updated {updated} files.")


if __name__ == "__main__":
    main()
