#!/usr/bin/env python3
"""Refresh the public Acai GitHub Discussions feed used by the static site."""

import json
import os
import pathlib
import tempfile
import urllib.error
import urllib.request


API_URL = "https://api.github.com/graphql"
REPOSITORY = pathlib.Path(__file__).resolve().parent.parent
OUTPUT = REPOSITORY / "discussions.json"


def graphql(token, query, variables=None):
    payload = json.dumps({"query": query, "variables": variables or {}}).encode()
    request = urllib.request.Request(
        API_URL,
        data=payload,
        headers={
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "User-Agent": "acai-discussions-feed",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.load(response)
    except urllib.error.HTTPError as error:
        details = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"GitHub GraphQL returned HTTP {error.code}: {details}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"Could not reach GitHub GraphQL: {error.reason}") from error
    if result.get("errors"):
        raise RuntimeError(f"GitHub GraphQL error: {json.dumps(result['errors'])}")
    return result["data"]["repository"]


def main():
    token = os.environ.get("GITHUB_TOKEN")
    if not token:
        raise RuntimeError("Set GITHUB_TOKEN to a token that can read public repository discussions")

    category_result = graphql(
        token,
        """
        query {
          repository(owner: "acai-lang", name: "acai-language") {
            discussionCategories(first: 100) {
              nodes { name slug emoji description }
            }
          }
        }
        """,
    )
    categories = category_result["discussionCategories"]["nodes"]

    discussions = []
    cursor = None
    while True:
        result = graphql(
            token,
            """
            query($cursor: String) {
              repository(owner: "acai-lang", name: "acai-language") {
                discussions(first: 100, after: $cursor, orderBy: {field: UPDATED_AT, direction: DESC}) {
                  nodes {
                    number title url bodyText createdAt updatedAt answerChosenAt
                    author { login }
                    category { name slug emoji }
                    comments { totalCount }
                  }
                  pageInfo { hasNextPage endCursor }
                }
              }
            }
            """,
            {"cursor": cursor},
        )
        page = result["discussions"]
        for discussion in page["nodes"]:
            author = discussion.pop("author")
            category = discussion.pop("category")
            comments = discussion.pop("comments")
            discussion["author"] = author["login"] if author else None
            discussion["category"] = category
            discussion["commentsCount"] = comments["totalCount"]
            discussion["answerChosen"] = discussion.pop("answerChosenAt") is not None
            discussions.append(discussion)
        if not page["pageInfo"]["hasNextPage"]:
            break
        cursor = page["pageInfo"]["endCursor"]

    feed = json.dumps(
        {"repository": "acai-lang/acai-language", "categories": categories, "discussions": discussions},
        ensure_ascii=False,
        indent=2,
    ) + "\n"
    if OUTPUT.exists() and OUTPUT.read_text(encoding="utf-8") == feed:
        print(f"Discussion feed is current ({len(discussions)} discussions).")
        return

    with tempfile.NamedTemporaryFile(
        mode="w", encoding="utf-8", dir=OUTPUT.parent, delete=False
    ) as temporary:
        temporary.write(feed)
        temporary_path = pathlib.Path(temporary.name)
    temporary_path.replace(OUTPUT)
    print(f"Updated discussion feed ({len(discussions)} discussions).")


if __name__ == "__main__":
    main()
