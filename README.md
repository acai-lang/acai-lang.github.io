# Acai Downloads

The official Acai programming language download page, published with GitHub Pages at [acai-lang.github.io](https://acai-lang.github.io).

The site is a dependency-free static page. It reads the public GitHub Releases API for `acai-lang/acai-language` and displays the newest available build for each platform alongside every release asset. Releases update automatically; no generated download list needs to be maintained.

The community discussions page at `discussions.html` shows published discussions grouped by their GitHub categories. Each discussion links to GitHub so visitors can read and reply there.

The documentation page at `documentation.html` mirrors Markdown files from the language repository's `docs/` directory, groups them by folder, and renders the Markdown directly in the browser. The `Update community content` GitHub Actions workflow refreshes both data files every six hours and after site changes; it can also be run manually from the Actions tab.

## Local preview

Open `index.html` or `discussions.html` in a browser, or serve this directory with any static web server. The downloads page needs an internet connection to fetch releases from GitHub.

To refresh the discussions feed locally, set `GITHUB_TOKEN` to a GitHub token and run `python3 scripts/update_discussions.py`.

To refresh the documentation catalogue locally, run `python3 scripts/update_documentation.py` with `GITHUB_TOKEN` set.

## Project links

- [Acai language source and releases](https://github.com/acai-lang/acai-language)
- [Acai community on Reddit](https://reddit.com/r/AcaiLanguage)
