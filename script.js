const RELEASES_URL = "https://api.github.com/repos/acai-lang/acai-language/releases?per_page=100";
const RELEASES_PAGE = "https://github.com/acai-lang/acai-language/releases";

const platforms = [
  { id: "windows", name: "Windows", icon: "W", detail: "64-bit installer", match: /windows|win(?:32|64|x64)|\.exe$/i },
  { id: "macos", name: "macOS", icon: "⌘", detail: "Mac installer", match: /mac|darwin|osx|\.pkg$|\.dmg$/i },
  { id: "linux", name: "Linux", icon: "⌁", detail: "64-bit archive", match: /linux|\.tar\.gz$|\.tgz$|\.deb$|\.appimage$/i },
];

const latestContainer = document.querySelector("#latest-release");
const latestNotes = document.querySelector("#latest-notes");
const platformContainer = document.querySelector("#platform-downloads");
const releaseContainer = document.querySelector("#release-list");
const errorContainer = document.querySelector("#download-error");

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date));
}

function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  const units = ["B", "KB", "MB", "GB"];
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size >= 10 || unit === 0 ? size.toFixed(0) : size.toFixed(1)} ${units[unit]}`;
}

function versionName(release) {
  return release.name || release.tag_name;
}

function createBadge(release) {
  return makeElement("span", `release-badge${release.prerelease ? " preview" : ""}`, release.prerelease ? "Pre-release" : "Stable");
}

function matchingAsset(platform, releases) {
  for (const release of releases) {
    const asset = release.assets.find(({ name }) => platform.match.test(name));
    if (asset) return { asset, release };
  }
  return null;
}

function renderLatest(release) {
  latestContainer.replaceChildren();
  const title = makeElement("p", "latest-version", versionName(release));
  const name = makeElement("p", "latest-name", release.tag_name);
  const meta = makeElement("div", "release-meta");
  meta.append(createBadge(release), makeElement("span", "", formatDate(release.published_at)));
  latestContainer.append(title, name, meta);
  latestNotes.href = release.html_url || RELEASES_PAGE;
}

function renderPlatforms(releases) {
  platformContainer.replaceChildren();
  for (const platform of platforms) {
    const card = makeElement("article", "platform-card");
    const icon = makeElement("span", "platform-icon", platform.icon);
    icon.setAttribute("aria-hidden", "true");
    const titleRow = makeElement("div", "platform-title-row");
    titleRow.append(makeElement("h3", "platform-title", platform.name));
    const download = matchingAsset(platform, releases);
    titleRow.append(makeElement("span", "platform-version", download ? download.release.tag_name : "not available"));
    const detail = makeElement("p", "platform-detail", download ? `${platform.detail} · ${formatSize(download.asset.size)}` : "No build for this platform in these releases.");
    const button = makeElement("a", `download-button${download ? "" : " unavailable"}`, download ? "Download" : "Unavailable");
    if (download) {
      button.href = download.asset.browser_download_url;
      button.setAttribute("download", "");
      button.setAttribute("aria-label", `Download ${download.asset.name} for ${platform.name}`);
      const arrow = makeElement("span", "", "↓");
      arrow.setAttribute("aria-hidden", "true");
      button.append(arrow);
    } else {
      button.setAttribute("aria-disabled", "true");
      button.href = RELEASES_PAGE;
      button.setAttribute("aria-label", `No ${platform.name} build is available. Browse all releases.`);
    }
    card.append(icon, titleRow, detail, button);
    platformContainer.append(card);
  }
}

function createAssetLink(asset) {
  const link = makeElement("a", "asset-link");
  link.href = asset.browser_download_url;
  link.setAttribute("download", "");
  link.append(makeElement("span", "", asset.name), makeElement("span", "asset-size", formatSize(asset.size)));
  return link;
}

function renderReleases(releases) {
  releaseContainer.replaceChildren();
  if (!releases.length) {
    releaseContainer.append(makeElement("p", "release-empty", "No releases have been published yet."));
    return;
  }
  for (const release of releases) {
    const item = makeElement("article", "release-item");
    const info = document.createElement("div");
    const heading = makeElement("div", "release-item-heading");
    heading.append(makeElement("h3", "", versionName(release)), createBadge(release));
    info.append(heading, makeElement("p", "release-item-meta", `${release.tag_name} · ${formatDate(release.published_at)}`));
    const assets = makeElement("div", "asset-list");
    assets.setAttribute("aria-label", `${release.assets.length} downloads for ${release.tag_name}`);
    for (const asset of release.assets) assets.append(createAssetLink(asset));
    if (release.assets.length === 0) assets.append(makeElement("span", "release-item-meta", "No downloadable assets"));
    item.append(info, assets);
    releaseContainer.append(item);
  }
}

async function loadReleases() {
  errorContainer.hidden = true;
  try {
    const response = await fetch(RELEASES_URL, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    const releases = await response.json();
    if (!Array.isArray(releases)) throw new Error("GitHub returned an unexpected release list");
    if (releases.length === 0) {
      latestContainer.replaceChildren(makeElement("p", "latest-name", "No releases have been published yet."));
      platformContainer.replaceChildren();
    } else {
      renderLatest(releases[0]);
      renderPlatforms(releases);
    }
    renderReleases(releases);
  } catch (error) {
    console.error("Unable to load Acai releases:", error);
    latestContainer.replaceChildren(makeElement("p", "latest-name", "Release information is temporarily unavailable."));
    platformContainer.replaceChildren();
    for (const platform of platforms) {
      const card = makeElement("article", "platform-card");
      card.append(makeElement("span", "platform-icon", platform.icon), makeElement("h3", "platform-title", platform.name));
      platformContainer.append(card);
    }
    releaseContainer.replaceChildren(makeElement("p", "release-empty", "Could not load releases from GitHub. Please retry in a moment."));
    errorContainer.hidden = false;
    errorContainer.replaceChildren(document.createTextNode("Couldn’t reach GitHub Releases. Check your connection and try again."));
    const retry = makeElement("button", "", "Retry");
    retry.type = "button";
    retry.addEventListener("click", loadReleases, { once: true });
    errorContainer.append(retry);
  }
}

loadReleases();
