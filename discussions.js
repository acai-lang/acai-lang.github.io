const DISCUSSIONS_URL = "discussions.json";
const GITHUB_DISCUSSIONS_URL = "https://github.com/orgs/acai-lang/discussions";
const emojiByShortcode = {
  ":mega:": "📣",
  ":speech_balloon:": "💬",
  ":bulb:": "💡",
  ":ballot_box:": "🗳️",
  ":pray:": "🙏",
  ":raised_hands:": "🙌",
};

const filterContainer = document.querySelector("#category-filters");
const discussionContainer = document.querySelector("#discussion-list");
const countContainer = document.querySelector("#discussion-count");
const errorContainer = document.querySelector("#discussion-error");
let categories = [];
let discussions = [];
let selectedCategory = "all";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function categoryIcon(emoji) {
  return emojiByShortcode[emoji] || "✳";
}

function formatDate(date) {
  return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(date));
}

function makeFilter(name, label, count) {
  const button = element("button", `category-filter${selectedCategory === name ? " active" : ""}`);
  button.type = "button";
  button.setAttribute("aria-pressed", String(selectedCategory === name));
  button.dataset.category = name;
  button.append(element("span", "category-filter-label", label), element("span", "category-count", String(count)));
  button.addEventListener("click", () => {
    selectedCategory = name;
    renderFilters();
    renderDiscussions();
  });
  return button;
}

function renderFilters() {
  filterContainer.replaceChildren(makeFilter("all", "All topics", discussions.length));
  for (const category of categories) {
    const count = discussions.filter((discussion) => discussion.category.slug === category.slug).length;
    const button = makeFilter(category.slug, `${categoryIcon(category.emoji)} ${category.name}`, count);
    button.title = category.description || category.name;
    filterContainer.append(button);
  }
}

function createDiscussionCard(discussion) {
  const card = element("article", "discussion-card");
  const category = element("span", "discussion-category", `${categoryIcon(discussion.category.emoji)} ${discussion.category.name}`);
  const heading = element("h3", "discussion-title");
  const titleLink = element("a", "", discussion.title);
  titleLink.href = discussion.url;
  titleLink.target = "_blank";
  titleLink.rel = "noreferrer";
  heading.append(titleLink);

  const excerptText = discussion.bodyText.trim().replace(/\s+/g, " ");
  const excerpt = element("p", "discussion-excerpt", excerptText.length > 260 ? `${excerptText.slice(0, 257).trimEnd()}…` : excerptText);
  const meta = element("div", "discussion-meta");
  meta.append(
    element("span", "", `@${discussion.author || "community"}`),
    element("span", "meta-separator", "·"),
    element("span", "", `Updated ${formatDate(discussion.updatedAt)}`),
    element("span", "meta-separator", "·"),
    element("span", "", `${discussion.commentsCount} ${discussion.commentsCount === 1 ? "reply" : "replies"}`),
  );

  const footer = element("div", "discussion-card-footer");
  if (discussion.answerChosen) footer.append(element("span", "answered-badge", "✓ Answered"));
  const replyLink = element("a", "discussion-reply-link", "Open discussion & reply");
  replyLink.href = discussion.url;
  replyLink.target = "_blank";
  replyLink.rel = "noreferrer";
  replyLink.setAttribute("aria-label", `Open ${discussion.title} on GitHub to read and reply`);
  replyLink.append(element("span", "", "↗"));
  footer.append(replyLink);
  card.append(category, heading, excerpt, meta, footer);
  return card;
}

function renderDiscussions() {
  const filtered = selectedCategory === "all"
    ? discussions
    : discussions.filter((discussion) => discussion.category.slug === selectedCategory);
  discussionContainer.replaceChildren();
  countContainer.textContent = `${filtered.length} ${filtered.length === 1 ? "discussion" : "discussions"}`;
  if (filtered.length === 0) {
    discussionContainer.append(element("p", "discussion-empty", selectedCategory === "all"
      ? "No discussions have been published yet."
      : "No discussions in this category yet. Start one on GitHub."));
    return;
  }
  for (const discussion of filtered) discussionContainer.append(createDiscussionCard(discussion));
}

async function loadDiscussions() {
  errorContainer.hidden = true;
  try {
    const response = await fetch(DISCUSSIONS_URL, { headers: { Accept: "application/json" }, cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load discussions (${response.status})`);
    const data = await response.json();
    if (!Array.isArray(data.categories) || !Array.isArray(data.discussions)) {
      throw new Error("The discussions feed has an invalid format");
    }
    categories = data.categories;
    discussions = data.discussions;
    renderFilters();
    renderDiscussions();
  } catch (error) {
    console.error("Unable to load Acai discussions:", error);
    countContainer.textContent = "Discussions unavailable";
    discussionContainer.replaceChildren(element("p", "discussion-empty", "Couldn’t load the community discussions right now."));
    errorContainer.hidden = false;
    errorContainer.replaceChildren(document.createTextNode("The discussion list couldn’t be loaded."));
    const retry = element("button", "", "Retry");
    retry.type = "button";
    retry.addEventListener("click", loadDiscussions, { once: true });
    errorContainer.append(retry);
    const fallbackLink = element("a", "discussion-fallback-link", "View discussions on GitHub");
    fallbackLink.href = GITHUB_DISCUSSIONS_URL;
    fallbackLink.target = "_blank";
    fallbackLink.rel = "noreferrer";
    errorContainer.append(fallbackLink);
  } finally {
    discussionContainer.setAttribute("aria-busy", "false");
  }
}

loadDiscussions();
