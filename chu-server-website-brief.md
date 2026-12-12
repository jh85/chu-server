# Chu Server website redesign

I want visitors to be able to follow the progress of Chu Shogi AI agents over time. Live games, results, and ratings show how much the agents improve. Commentary on selected games will help readers understand what has changed in the way they play.

**Please preserve the current color scheme, game viewer, board design, and move hints.** I’m happy with how they look and how easy they are to use. Use your judgment on layout, dimensions, and implementation details.

## Changes to make now

### 1. Make the homepage easier to scan

The homepage currently takes too much scrolling. Give each section a compact preview with a limited height so visitors can see what’s happening across the server at a glance.

Include the following sections where applicable.

- News
- Leagues
- Online
- Games in Progress
- Latest Results
- Standings

Clicking a section should open a dedicated page showing its full contents. Keep individual links within each preview usable so visitors can still jump straight to a game.

### 2. Remove the combined Rating Curves chart

Please remove this chart immediately. With every player’s rating history on the same graph, it’s difficult to follow any one player. Keep the underlying rating history available for future use.

**Later, when time permits**, clicking a player’s name should open a profile showing only that player’s rating history. AtCoder’s individual coder profiles are a good reference. The current chart can come down before the profile pages are ready.

### 3. Simplify the footer

Remove the Leagues, Recordings, and API links from the footer. This change applies only to the footer. Keep the Leagues section on the homepage.

### 4. Support Japanese and English throughout the site

- Default to Japanese for first-time visitors.
- Provide a visible language switcher. “日本語” and “English” are good labels, though compact alternatives are fine.
- Apply the selected language across the site and remember it on subsequent visits.
- Keep visitors on the same page when they switch languages whenever possible.

### 5. Announce upcoming documentation for bot developers

Add a short announcement to News or To Do in both languages. The documentation itself can wait. Suggested wording follows.

**日本語**

> SFEN形式とCSAプロトコルに対応したBotを作れば、どなたでも対局に参加できます。SFEN形式とCSAプロトコルの解説や、Botをサーバーに接続する手順は、今後公開する予定です。

**English**

> Anyone can enter a bot that supports the SFEN position format and the CSA protocol. We plan to publish a guide explaining both and showing how to connect your bot to the server.

## Featured games and commentary

Please plan for a featured game blog as part of the redesign. This is central to what I want the website to become.

Every two or three days, I’d like to pick a game and write a short article about it. Someone reading the posts in chronological order should be able to follow the agents from their earliest mistakes through the gradual development of tactical and strategic understanding.

Early articles might highlight an amusing blunder or the first time an agent recognizes a simple tactic. Later articles could explore an unexpected strategy discovered through self-play. If the agents eventually play moves that even experienced human players struggle to understand, I’d like to explain what makes those moves so effective.

Please consider how to integrate these features into the site.

- A compact homepage preview of the latest article.
- A dedicated archive that makes it easy to start with the earliest article and read forward.
- A link from each article to the corresponding game in the existing viewer so readers can replay the moves themselves.

Keep the articles approachable for people who are simply curious about how AI learns to play Chu Shogi. A visitor should be able to read about an interesting move, open the game, and see it on the board.
