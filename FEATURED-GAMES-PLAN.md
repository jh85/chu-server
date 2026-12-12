# Featured games and commentary: integration plan

How the every-few-days game blog fits the redesigned site. News (already
built, `web/news.rs`) stays for short announcements; articles are a separate,
richer type that always points at a game in the existing viewer.

## Article model

- One article = one directory, `articles/<date>-<slug>/`, with `ja.md` and
  `en.md` plus front matter: title, game id, and an optional focus ply
  (the interesting move). Two languages because the whole site is bilingual;
  if one is missing, show the other with a short notice.
- Read from disk per request (a dozen small files; no rebuild to publish,
  no database migration, git history keeps the chronology). A `pulldown-cmark`
  dependency renders the markdown; sanitize or trust it since only the
  author writes files.

## Pages and routes

- `/blog` — archive, oldest first with entry numbers (第1回, …) and a
  "start here" pointer, so the agents' progress reads as one story. Each
  entry links the article and its game.
- `/blog/<slug>` — the article in the visitor's language, a prominent
  "replay in the viewer" link to `/game/<id>`, and prev/next article links
  to keep chronological reading flowing.
- Homepage — a compact "Featured game" card above News with the latest
  article's title, date, and two-line excerpt, linking to the article.

## Deep links into the viewer

- Extend the viewer with an optional `?ply=N`: on load, `board.js` jumps to
  ply N. Articles then link straight at the blunder, tactic, or discovery
  they discuss ("open the game and see it on the board" in one click).
- Small change, large payoff for the "curious visitor" flow the brief wants.

## Authoring flow

1. Pick a game, write `ja.md` / `en.md` with front matter.
2. Commit and push; pull on the server (no rebuild needed if articles are
   read from disk — only the first implementation needs a deploy).
3. The article appears on `/blog`, in the homepage card, and links its game.

## Suggested build order

1. Article files + `/blog/<slug>` rendering (bilingual, game link).
2. `?ply=N` viewer jump + focus-ply links from articles.
3. `/blog` archive (oldest-first) + homepage "Featured game" card.
4. Prev/next links and language fallback notice.
