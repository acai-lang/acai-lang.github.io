const DOCUMENTATION_URL = "documentation.json";
const SOURCE_ROOT = "https://github.com/acai-lang/acai-language/blob/main/";
const RAW_ROOT = "https://raw.githubusercontent.com/acai-lang/acai-language/main/";
const categoryNames = {
  overview: "Overview",
  deprecations: "Deprecations",
  installing: "Installing",
  tutorial: "Tutorial",
  whatsnew: "What’s new",
};
const categoryOrder = ["overview", "tutorial", "installing", "whatsnew", "deprecations"];
const contentContainer = document.querySelector("#docs-content");
const reader = document.querySelector(".docs-reader");
const navigation = document.querySelector("#docs-nav");
const searchInput = document.querySelector("#docs-search");
const countLabel = document.querySelector("#docs-count");
const errorMessage = document.querySelector("#docs-error");
let documents = [];
let selectedPath = "";

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function categoryFor(path) {
  const parts = path.split("/");
  return parts.length > 2 ? parts[1] : "overview";
}

function categoryLabel(category) {
  return categoryNames[category] || category.replace(/[-_]/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function documentTitle(documentData) {
  const heading = documentData.content.match(/^#\s+(.+?)\s*#*\s*$/m);
  if (heading) return heading[1].replace(/[`*_~]/g, "");
  const name = documentData.path.split("/").pop().replace(/\.md$/i, "").replace(/[-_]/g, " ");
  return name.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function slugify(text) {
  return text.toLowerCase().trim().replace(/[`*_~]/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s+/g, "-");
}

function sourceUrl(path) {
  return `${SOURCE_ROOT}${path.split("/").map(encodeURIComponent).join("/")}`;
}

function resolveDocumentLink(target, path) {
  const source = new URL(path.split("/").map(encodeURIComponent).join("/"), SOURCE_ROOT);
  const resolved = new URL(target, source);
  if (resolved.protocol === "mailto:") return resolved.href;
  if (resolved.protocol !== "https:") return null;
  if (resolved.hostname !== "github.com") return resolved.href;

  const repoPath = decodeURIComponent(resolved.pathname.replace(/^\/acai-lang\/acai-language\/blob\/main\//, ""));
  if (repoPath === resolved.pathname) return resolved.href;
  if (/\.md$/i.test(repoPath)) {
    const link = new URL("documentation.html", window.location.href);
    link.searchParams.set("file", repoPath);
    link.hash = resolved.hash;
    return link.href;
  }
  return `${RAW_ROOT}${repoPath.split("/").map(encodeURIComponent).join("/")}${resolved.search}${resolved.hash}`;
}

function renderInline(text, parent, documentData, headingIds) {
  const expression = /(!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)|`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|\*(.+?)\*|_(.+?)_|~~(.+?)~~)/g;
  let cursor = 0;
  for (const match of text.matchAll(expression)) {
    const index = match.index;
    if (index > cursor) parent.append(document.createTextNode(text.slice(cursor, index)));
    if (match[2] !== undefined) {
      const image = document.createElement("img");
      image.alt = match[2];
      image.loading = "lazy";
      const imageUrl = resolveDocumentLink(match[3], documentData.path);
      if (imageUrl) image.src = imageUrl.replace("github.com/acai-lang/acai-language/blob/main/", "raw.githubusercontent.com/acai-lang/acai-language/main/");
      image.addEventListener("error", () => image.replaceWith(document.createTextNode(match[2] || "Image unavailable")), { once: true });
      parent.append(image);
    } else if (match[5] !== undefined) {
      const link = document.createElement("a");
      renderInline(match[5], link, documentData, headingIds);
      const href = resolveDocumentLink(match[6], documentData.path);
      if (href) {
        link.href = href;
        if (new URL(href).origin !== window.location.origin) {
          link.target = "_blank";
          link.rel = "noreferrer";
        }
      }
      parent.append(link);
    } else if (match[7] !== undefined) {
      parent.append(makeElement("code", "inline-code", match[7]));
    } else if (match[8] !== undefined || match[9] !== undefined) {
      const strong = document.createElement("strong");
      renderInline(match[8] ?? match[9], strong, documentData, headingIds);
      parent.append(strong);
    } else if (match[10] !== undefined || match[11] !== undefined) {
      const emphasis = document.createElement("em");
      renderInline(match[10] ?? match[11], emphasis, documentData, headingIds);
      parent.append(emphasis);
    } else {
      const deletion = document.createElement("del");
      renderInline(match[12], deletion, documentData, headingIds);
      parent.append(deletion);
    }
    cursor = index + match[0].length;
  }
  if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
}

function isBlockStart(line) {
  return /^ {0,3}(?:#{1,6}\s|```|~~~|>|[-*_]\s*(?:[-*_]\s*){2,}$)/.test(line)
    || /^ {0,3}(?:[-+*]\s+|\d+[.)]\s+)/.test(line);
}

function renderMarkdown(markdown, documentData) {
  const fragment = document.createDocumentFragment();
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const headingIds = new Map();
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)?.*$/);
    if (fence) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !new RegExp(`^ {0,3}${fence[1][0]}{${fence[1].length},}\\s*$`).test(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      const pre = document.createElement("pre");
      const code = makeElement("code", fence[2] ? `language-${fence[2]}` : "");
      code.textContent = codeLines.join("\n");
      pre.append(code);
      fragment.append(pre);
      continue;
    }

    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      const baseId = slugify(heading[2]);
      if (level === 1 && heading[2].replace(/[`*_~]/g, "").trim().toLocaleLowerCase() === documentTitle(documentData).toLocaleLowerCase()) {
        headingIds.set(baseId, 1);
        index += 1;
        continue;
      }
      const headingNode = document.createElement(`h${Math.min(level + 1, 6)}`);
      headingNode.dataset.markdownLevel = String(level);
      renderInline(heading[2], headingNode, documentData, headingIds);
      const occurrence = headingIds.get(baseId) || 0;
      headingIds.set(baseId, occurrence + 1);
      headingNode.id = occurrence ? `${baseId}-${occurrence}` : baseId;
      fragment.append(headingNode);
      index += 1;
      continue;
    }

    if (/^ {0,3}(?:([-*_])\s*){3,}$/.test(line)) {
      fragment.append(document.createElement("hr"));
      index += 1;
      continue;
    }

    if (/^ {0,3}>/.test(line)) {
      const quoteLines = [];
      while (index < lines.length && /^ {0,3}>/.test(lines[index])) {
        quoteLines.push(lines[index].replace(/^ {0,3}> ?/, ""));
        index += 1;
      }
      const quote = document.createElement("blockquote");
      quote.append(renderMarkdown(quoteLines.join("\n"), documentData));
      fragment.append(quote);
      continue;
    }

    const listMatch = line.match(/^ {0,3}([-+*]|\d+[.)])\s+/);
    if (listMatch) {
      const ordered = /^\d/.test(listMatch[1]);
      const list = document.createElement(ordered ? "ol" : "ul");
      while (index < lines.length) {
        const itemMatch = lines[index].match(/^ {0,3}([-+*]|\d+[.)])\s+(.*)$/);
        if (!itemMatch || /^\d/.test(itemMatch[1]) !== ordered) break;
        const item = document.createElement("li");
        renderInline(itemMatch[2], item, documentData, headingIds);
        list.append(item);
        index += 1;
      }
      fragment.append(list);
      continue;
    }

    const paragraphLines = [line];
    index += 1;
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) {
      paragraphLines.push(lines[index]);
      index += 1;
    }
    const paragraph = document.createElement("p");
    renderInline(paragraphLines.join(" "), paragraph, documentData, headingIds);
    fragment.append(paragraph);
  }
  return fragment;
}

function renderNavigation() {
  const search = searchInput.value.trim().toLocaleLowerCase();
  const filtered = documents.filter((documentData) => {
    const haystack = `${documentTitle(documentData)} ${documentData.path} ${categoryLabel(categoryFor(documentData.path))}`.toLocaleLowerCase();
    return haystack.includes(search);
  });
  navigation.replaceChildren();
  const grouped = new Map();
  for (const documentData of filtered) {
    const category = categoryFor(documentData.path);
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category).push(documentData);
  }
  const orderedCategories = [...grouped.keys()].sort((left, right) => {
    const leftOrder = categoryOrder.indexOf(left);
    const rightOrder = categoryOrder.indexOf(right);
    return (leftOrder < 0 ? categoryOrder.length : leftOrder) - (rightOrder < 0 ? categoryOrder.length : rightOrder)
      || categoryLabel(left).localeCompare(categoryLabel(right));
  });
  for (const category of orderedCategories) {
    const section = makeElement("section", "docs-category");
    const heading = makeElement("h2", "docs-category-title", categoryLabel(category));
    section.append(heading);
    const categoryDocuments = grouped.get(category).sort((left, right) => {
      const priority = (item) => /\/(?:main|introduction)\.md$/i.test(item.path) ? 0 : 1;
      return priority(left) - priority(right) || documentTitle(left).localeCompare(documentTitle(right));
    });
    for (const documentData of categoryDocuments) {
      const button = makeElement("button", `docs-link${documentData.path === selectedPath ? " active" : ""}`, documentTitle(documentData));
      button.type = "button";
      button.dataset.path = documentData.path;
      button.setAttribute("aria-current", String(documentData.path === selectedPath));
      button.addEventListener("click", () => openDocument(documentData.path, true));
      section.append(button);
    }
    navigation.append(section);
  }
  countLabel.textContent = `${filtered.length} of ${documents.length} pages`;
}

function openDocument(path, updateHistory) {
  const documentData = documents.find((item) => item.path === path);
  if (!documentData) return;
  selectedPath = documentData.path;
  renderNavigation();
  if (updateHistory) {
    const url = new URL(window.location.href);
    url.searchParams.set("file", selectedPath);
    url.hash = "";
    window.history.pushState({ file: selectedPath }, "", url);
  }

  contentContainer.replaceChildren();
  const heading = makeElement("h2", "docs-page-title", documentTitle(documentData));
  heading.id = slugify(documentTitle(documentData));
  const meta = makeElement("div", "docs-page-meta");
  const category = makeElement("span", "docs-page-category", categoryLabel(categoryFor(documentData.path)));
  const source = makeElement("a", "docs-source-link", "View Markdown source ↗");
  source.href = sourceUrl(documentData.path);
  source.target = "_blank";
  source.rel = "noreferrer";
  meta.append(category, source);
  const body = makeElement("div", "markdown-body");
  body.append(renderMarkdown(documentData.content, documentData));
  contentContainer.append(heading, meta, body);
  reader.setAttribute("aria-busy", "false");
  document.title = `${documentTitle(documentData)} — Acai`;
  if (window.location.hash) {
    requestAnimationFrame(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView());
  } else {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

async function loadDocumentation() {
  errorMessage.hidden = true;
  try {
    const response = await fetch(DOCUMENTATION_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load documentation (${response.status})`);
    const data = await response.json();
    if (!Array.isArray(data.documents)) throw new Error("The documentation catalogue has an invalid format");
    documents = data.documents;
    renderNavigation();
    const requestedPath = new URLSearchParams(window.location.search).get("file");
    const firstDocument = documents.find((item) => item.path === requestedPath) || documents.find((item) => item.path === "docs/main.md") || documents[0];
    if (!firstDocument) {
      contentContainer.replaceChildren(makeElement("p", "docs-empty", "No documentation pages are available."));
      reader.setAttribute("aria-busy", "false");
      return;
    }
    openDocument(firstDocument.path, !requestedPath);
  } catch (error) {
    console.error("Unable to load Acai documentation:", error);
    reader.setAttribute("aria-busy", "false");
    contentContainer.replaceChildren(makeElement("p", "docs-empty", "The documentation could not be loaded."));
    errorMessage.hidden = false;
    errorMessage.replaceChildren(document.createTextNode("Couldn’t load the documentation catalogue."));
    const retry = makeElement("button", "", "Retry");
    retry.type = "button";
    retry.addEventListener("click", loadDocumentation, { once: true });
    errorMessage.append(retry);
    const source = makeElement("a", "discussion-fallback-link", "Browse Markdown on GitHub");
    source.href = "https://github.com/acai-lang/acai-language/tree/main/docs";
    source.target = "_blank";
    source.rel = "noreferrer";
    errorMessage.append(source);
  }
}

searchInput.addEventListener("input", renderNavigation);
window.addEventListener("popstate", () => {
  const path = new URLSearchParams(window.location.search).get("file");
  if (documents.some((documentData) => documentData.path === path)) openDocument(path, false);
});
loadDocumentation();
