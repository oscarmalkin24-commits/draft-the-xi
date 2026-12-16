# Draft the XI

An independent football draft game. Spin a club-season, choose a player into a position group, and simulate 38 fictional fixtures. Choose one or more of 12 leagues and a 4-3-3, 4-4-2 or 3-5-2. Open `index.html` to play locally with the accompanying files in the same folder.

## Roster data and attribution

`squads.js` is an adapted subset of [OpenFootballBase-Data, data-1.48.1](https://github.com/florentfougeres/OpenFootballBase-Data/releases/tag/data-1.48.1), with squad information from Wikipedia contributors. The adapted data is available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Original Wikipedia page/revision links are included alongside each club-season in the data and visible in the game. No club badges, player photos, third-party ratings, or assets from the inspiration game are included.

Coverage: 2014/15–2025/26 as labelled by the source. 12 men’s leagues, 2,388 club-season squads and 73,790 draft records, not unique players. These are usable historical squad snapshots, not exhaustive league coverage. The adaptation keeps only attested entries with known position groups and source pages, deduplicates players within a squad, omits squads with fewer than eight eligible players, and adds a historical points-per-game metric. MLS uses the source’s split-year labels. The published data file is a JavaScript assignment: each club array holds league code, season, club name, points per game multiplied by 100 (or null), source URLs and player arrays (name, broad position, identity key).

Club form is computed from results in the same release (including results from [OpenFootball](https://github.com/openfootball)), only with at least 18 scored matches available; missing form is neutral. Base results may be incomplete. Club form is a game mechanic, not a rating of the individuals. The simulator uses group averages, a small same-club-season chemistry bonus, formation and seeded pseudo-random scoring against fictional opponents. The 38-game fixture count is common to all pools and is not an official league schedule. Fixture results and draft options are purely for play.

## Mate challenge

GitHub Pages hosts a static site. Challenge links encode pool, formation and a seed locally, not personal data. Players can build different teams; if eligible position groups change, available clubs can change too. Compare points by sharing copied results. There are no live rooms, shared score storage, or user accounts.

`build_data.py` recreates `squads.js` using DuckDB. Download the tagged archive above and extract it into a `source` directory before running `uv run --no-project --with duckdb python build_data.py`. Browser checks can be run with `uv run --no-project --with playwright python test_game.py <site-url>`.
