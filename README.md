# ATM Audience Dashboard

Live at https://atm.mattbecher.com (also https://tohomito.github.io/atm-dashboard/). Team use only; search engines are blocked.

One page, in the Audience Scorecard's design, built from two data sources:

Page order (Data & insights view): Overview, September baseline summary, At a glance, the 7/14/30-day section, B–E, F (posts), G (video), baseline detail 01–06. The Actions view holds "What the numbers say", the actions, and 08 (data sources and fixes).

| Sections | Data | Refresh |
|---|---|---|
| The 7/14/30-day section, the Overview scorecards, YouTube watch hours in B, F (posts) | The ATM Daily Social Pulse Google Sheet, read live each time the page opens, plus `js/archive.js` | Whenever the daily run writes to the sheet |
| Headline numbers (in At a glance), B–E, the September baseline (summary and 01–08), footer | The files in `data/scorecard/` | When new monthly files are copied in |
| Header, "What the numbers say" and the Actions view | `data/analysis.csv`, written across every source with the optimization log as context | Rewritten each month after the monthly files arrive |
| "At a glance" and the key measures | Computed in the page from both sources | Every time the page opens |

The header shows the date of each source.

## Files

- `index.html`: the page. Layout and chart code come from Rob's scorecard. Every scorecard number and text block is filled from `data/scorecard/`.
- `data/scorecard/`: the monthly files (pilot: Rob's Oct 7, 2026 handoff export). `chart_style.json` holds how each chart is drawn and belongs to the dashboard, not the monthly run.
- `js/daily_data.js`: reads the Daily Pulse, Creative and Flat Feed tabs and builds the daily series.
- `js/daily_view.js`: draws the daily sections with the scorecard's chart code.
- `js/glance.js`: the toolbar (Data & insights / Actions switch, Refresh, the "Ask Claude" box), the "At a glance" insights for 7 days / 14 days / 30 days / All, and the key-measures panel.
- `js/archive.js`: history the sheet doesn't hold (posts through Oct 5, 2026; LinkedIn monthly totals May to Sep 2026).
- `data/execs.csv`: executive titles for the executives section (data key D), read from the ATM Kitchen board item names and post copy. Add a row when a new title is known; the section follows the posts on its own.
- `js/carousel.js`: the chart carousels in sections 02 to 05. They page only with the arrow buttons or arrow keys.
- `tools/build_unified.py` and `tools/scorecard_loader.js`: rebuild `index.html` from the scorecard's published page (layout, section order, wording fixes). Run `python3 -I tools/build_unified.py <handoff folder> .`; the build reads `scorecard_loader.js` from its own folder.
- `docs/DATA_SPEC.md`: the files Rob's monthly run must save to SharePoint.
- `tools/build_ask.py`: builds every figure the dashboard cites (analysis, monthly tiles, all chart data, tables, post history) into two private Google Docs in the "ATM Dashboard: Claude data" Drive folder. The "Ask Claude" box links to those Docs, and Claude opens them through the asker's own Google Drive connector, so the full data never sits on the public site. Steps are in the script's header.

## Rules that keep it working

- The Google Sheet must stay shared as "Anyone with the link can view" (or edit). If its column layout changes, `js/daily_data.js` needs a matching update.
- Monthly files must follow `docs/DATA_SPEC.md`. To refresh by hand, replace the files in `data/scorecard/` and commit.
- After any change to `data/` or `js/archive.js`, refresh the two Google Docs (steps in `tools/build_ask.py`), so the ask box reads current figures.
- Keep the Actions view to real, open actions. When a setup task, tracking fix or priority is done, delete its row from `data/analysis.csv` in the same change (and at each monthly rewrite, drop anything finished). Principles and reading notes do not go in the Actions view; notes stay in `analysis.csv` as `note` rows for the Ask Claude data only.
- Section letters (B to G) are set by page order in code (`ATMReletter` in index.html), not by the data keys. To move a section, move its markup and mark it `data-lettered`; the internal keys (`B`, `C`, `D`, `E` in the monthly files) stay as they are.
- Date-stamp team flags: they come from the monthly analysis and show the date of the analysis they came from.
- People who use the ask box need Google Drive connected in Claude and access to the Drive folder.
- Use the dashboard from its direct address, https://atm.mattbecher.com. The Notion embed is retired.

## GA4 (weekly)

`data/ga4/` holds the site figures from GA4 (property 489265998, read through Supermetrics): new vs returning users by month (`new_returning.csv`), sessions by channel for the last 30 days (`channels_30d.csv`, grouped from `sources_raw_30d.csv`), top landing pages and event counts, plus `meta.json` with the pull date and window. 

Internal traffic: `channels_30d.csv` has an `internal` column (yes/no). Sessions from the Wix site editor (source containing `editor.wix.com`) are grouped as "Internal: site editor (Wix)" and marked yes; the page leaves internal channels out of the 30-day session total, the top channels and the chart, and reports them on a separate line. `new_returning_external.csv` has the same columns as `new_returning.csv` but leaves those sources out, and the new-vs-returning figures use it when `meta.json` has `"internal_split": true` (so a stale copy is never used). Links opened from Teams, Word, Excel and Outlook are grouped as "Teams and Office links" and count as external: a breakdown in October 2026 showed them to be mostly first-time visitors from hundreds of cities, landing on /vote. Staff who arrive another way (typed URL, newsletter) cannot be told apart in GA4 without an internal-traffic filter on the property. Landing pages and events still include internal sessions.

A scheduled task rewrites these files every Monday morning; the page reads them when it opens. They feed the Overview's new-vs-returning card and the Site tab in At a glance.

### AI assistant referrals (monthly)

`data/ga4/ai_referrals.csv` holds one row per month: `month`, `sessions`, `users`, `by_source` (e.g. "ChatGPT 5; Gemini 2") and `pulled`. Sessions are GA4 sessions whose `sessionSource` contains an AI assistant (chatgpt, openai, gemini, bard, perplexity, claude, anthropic, copilot, deepseek, grok, meta.ai, mistral, you.com, phind), matched on source and not medium, so ChatGPT visits tagged `organic` still count; the ATM Channels group's AI Assistant bucket misses those. Months with none get a row with 0. The Overview scorecards show the last month in the file against the average of the three before it. The figure is a floor: many clicks from AI apps arrive with no referrer and count as Direct. The monthly close-out task adds the month just closed.

## LinkedIn, Instagram and YouTube (daily)

`data/sm/` holds the platform figures read through Supermetrics (LinkedIn Pages account 105562357, Instagram Insights 17841471383675991, YouTube channel UCWvL_mFJEBQBEtnT5INEgIQ). A scheduled task adds the newest days every morning with `tools/sm_upsert.py`, which merges new rows by key and never drops old ones.

| File | Key | Columns |
|---|---|---|
| `li_daily.csv` | date | impressions, clicks, likes, comments, shares, page_views, new_followers (organic) |
| `li_posts.csv` | post_id | post date, media, lifetime impressions, clicks, likes, comments, shares, the post text (up to 1,000 characters) |
| `ig_posts.csv` | media_id | post date, type, url, views, reach, likes, comments, shares, saves, interactions, the caption (up to 1,000 characters) |
| `ig_28d.csv` | end_date | reach and views for the 28 days ending that date |
| `yt_daily.csv` | date | views, minutes watched, subscribers gained and lost |
| `yt_monthly.csv` | month | the same by month, with the last day covered for the current month |
| `totals.csv` | date | LinkedIn followers, Instagram followers, YouTube subscribers |

Where these overlap the daily sheet they win. The sheet still supplies the LinkedIn peer set and the hand-tagged person, company and series on each post; posts without a tag get the guest's name and company from the post text. Posts before Oct 6, 2026 stay in `js/archive.js`.

- LinkedIn's per-post report (update_details) runs 0 to 5 days behind LinkedIn, and it dates each post by when it was created, which for a scheduled post can be days before it went live (Michael Fitzsimmons' post was created Nov 25 and went live Nov 30). The daily pull lists posts LinkedIn has but the report has not returned yet (ugc_details) in data/sm/meta.json as li_waiting, and the Top content table names how many are waiting. They are never added with blank figures; the report fills them in when it catches up.

## Briefings (weekly)

The Briefings view has two tabs. `data/briefings.csv` holds the written parts of the editorial briefing, rewritten every Monday by a scheduled task:

- `meta`: the week's label and what the briefing covers.
- `pattern` (three) and `experiment` (two): this week's editorial decisions for Hannah. `posts` lists supporting posts as `li:<post_id>` or `ig:<media_id>` from `data/sm/`; the page fills in their numbers. `tags` names the dimensions (Topic, Format, Guest participation, Distribution). Experiments carry an `owner` and a `next_step` saying how to measure them.

`data/tests.csv` is the record of past tests and standing practices shown under the editorial briefing: `id`, `name`, `started`, `area` (Topic, Format, Guest participation, Distribution, separated by ;), `verdict` (Running, Keep doing, No clear effect, Not decided, Not measured, Stopped), `evidence` (numbers that support the verdict), `adherence` (whether the team still does it), `next_step` and `source`. The weekly task adds each new experiment as Running and gives it a verdict once the data is in.

Client and partner proof is worked out on the page from the posts. A post is tagged to a partner from the guest's company in its first line, the ATM Kitchen board, or, when neither names one, the partner and company names that appear in the post text. `data/companies.csv` maps each company named in a post to a parent partner and an industry; add a row when a new company appears, or edit one to regroup. Series are ATM's nine defined series (Hannah, Oct 27): On The Record, Insider Scoop, Trend Watch, Masterclass Off Duty, Brand Digest, Media Diet, The Heart Beat, Newsroom and Industry Movers & Shakers. Series and partner come first from the ATM Kitchen board: `data/board_tags.csv` holds each board item's approved tags (audit approved Oct 31), and the page matches a post to its item by the post link the audit found, or else by live date (within a day) and the guest's surname in the item name. Without a board match, series come from post tags, otherwise from the post text. `tools/board_tags.py` refreshes the file from a read-only export of the board; the Monday briefing task runs it. Moment Maker, client series, the Moment Awards, Moments That Matter (long-form event coverage on the web and its social teasers) and Events (other social cuts from events) are programs, not series. Launch coverage, such as Stagwell or datafuelX, is Newsroom (Hannah, Oct 29).

Series callouts: the At a glance list adds a line only when a series stands out in the chosen time frame and channel (LinkedIn, Instagram or all). A series needs 3+ posts, a median post at 1.5x or more (running ahead) or 0.6x or less (lagging) of the median post on its channel in the same window, and two-thirds of its posts on that side. Series per post come from `js/tags.js` (board tags first). Each callout links to the series profile in Briefings.

## Roadmap and experiments (Briefings tab) and Coming up (Client and partner proof)

"Roadmap and experiments" is its own Briefings tab (`#briefings/roadmap`). On the left, one calendar draws every dated roadmap item on a shared timeline, coloured by type, with the legend below it, so a month reads across campaigns, content, platform, measurement, paid ads and events at once. It shows 3, 6 (the default) or 12 months from the current month. Events of five days or less are diamonds; Idea Bank items are dashed or hollow. Items running longer than 180 days and process work stay off the calendar as background. Events sit in the top rows of the calendar. On the right: this week's two experiments from `data/briefings.csv` (title and owner, with what to do and the number to beat folded under each), then the scheduled or running optimizations that start in the next 30 days, process work included. The editorial tab links to it in place of the experiments.

"Coming up", in Client and partner proof, lists the events in the next 90 days, what else ATM has on the roadmap that week, and the partners each event fits, with a Build a pitch in Claude button. It follows the Partner and Industry filters: pick Disney and only the events that fit Disney show. A Measurement test that runs through an event gets a "read with care" line on the event's card.

- `data/roadmap.csv`: the ATM Optimization Roadmap (monday board 18437816926), Idea Bank, Scheduled and Running items. `tools/roadmap.py` refreshes it from a read-only export of the board (get_board_items_page with includeColumns and columnIds `color_mm8m6er`, `color_mm8mmdr1`, `dropdown_mm8m4zzj`, `timerange_mm8m47wc`, `text_mm8mwdmp`, limit 500): `python3 -I tools/roadmap.py <export.json>`. The Monday briefing task runs it alongside `tools/board_tags.py`. An event with no Timeline yet shows as "dates to come"; the team adds dates on the board when they are announced (Matthew, Dec 22).
- `data/event_fit.csv`: per event item (`item_id`), the partners it fits (`;`-separated, spelled as in the Partner field and `data/companies.csv`) and one pitch line. Add a row when an event is added to the roadmap. `est_start` and `est_end` hold estimated dates for an event the board has no dates for yet (last year's dates moved to the same weekdays); the page marks them "est. dates", and dates added on the board take over. The weekly briefing never edits existing rows, so the estimates stay until someone changes them.
- "Build a pitch in Claude" on each Coming up card opens a new Claude chat with the event, the roadmap around it and each partner's record on ATM from the tagged post data (posts, how many beat the median, the strongest post), plus a starter prompt. With a partner filter set, it writes for that partner. Project counts on the partner chips come from `data/board_tags.csv`.

## Brand theme

The page follows ATM's 2026 brand guidelines. `assets/brand.css` sets the brand palette, Montserrat and the black brand bar, and is layered over the token block by `tools/build_unified.py`. The build also swaps the old fonts (Archivo, IBM Plex) for Montserrat. Channel colours come from the logo's approved backgrounds: LinkedIn blue, Instagram magenta, newsletter green, YouTube red. `assets/atm-logo-white.png` and `assets/wave.jpg` come from the guidelines PDF.

## Monthly figures (data/monthly/)

The monthly sections (A to E: headline numbers, the last 12 months, syndication, the executive tally and top posts) come from the latest monthly measurement report. Each run writes `data/monthly/`:
- `stat_tiles.csv`: section A (8 tiles, section key `A · September at a glance`, kept as the template's key) and section C (3 tiles). `data_vintage` reads like `Oct 28 2026 report (Oct 1-27 window)`; the Overview reads the month from the bracket. The verified-clicks tile detail must contain `rate X% of delivered (was Y%)`.
- `page_text.csv`: key,text overrides for A–E headings and ledes.
- `chart_index.json`: per-chart caption overrides (card_title, commentary, source, data_vintage).
- `charts/s-li.csv, s-ig.csv, s-yt.csv, s-ga.csv, s-nl.csv, s-sect.csv`: the last 12 months and the month's sectors. `s-syn.csv` is the month's syndication chart only.
- Repost lift per post for the partner, series and industry profiles lives in `data/syndication.csv` (month, date, post_id, person, company, label, organic, syndicated, reposters, reposter_followers, atm_followers).
- Reposts (weekly, Mondays): the weekly repost read in Matt's signed-in Chrome reads the Reposts list on every LinkedIn post from the last 21 days and runs `python3 -I tools/reposts.py <read.json>`. That keeps `data/reposts.csv` (one row per repost: who, plain or with their own words, approximate date, follower count, engagement), rebuilds those posts' rows in `data/syndication.csv`, and writes `data/repost_estimates.csv`: the impressions plain reposts appear to have added to ATM's post, against posts of the same age with no reposts, from the daily snapshots in `data/sm/li_post_history.csv` (written by `tools/post_history.py` in the daily pull). LinkedIn shows a repost's own impressions only to the reposter, so the reposters' combined followers are shown as a potential audience: not deduplicated, and not how many people saw the repost. `followers_unknown` in `data/syndication.csv` counts reposters whose follower count has not been read yet; the cards say so. Append each month's posts with reposts that carried the reposter's own words; never overwrite earlier months. Rows match their post by LinkedIn post id, or by date (within a day) and featured person or company. Every run also adds a line to `data/repost_runs.csv`, the run log: posts read, reposts found (with the reposter's own words and plain), follower counts read and still blank, the biggest lift, and whether the run worked. `tools/reposts.py` writes it; a run that cannot read LinkedIn logs itself with `python3 -I tools/reposts.py --failed <date> "<reason>"`. Briefings (Client and partner proof) shows the latest run above the filters, and flags a failed run or one more than 8 days old.
- `tables/table_1.csv`: top posts. `flags.csv`: the three flags for the team.
- `chart_style.json`: optional chart option overrides.

After changing anything in `data/monthly/`, run `python3 tools/apply_monthly.py` from the repo root and commit both `data/monthly/` and `data/scorecard/`: the page reads `data/scorecard/`. A full rebuild is not needed (it also calls the same step, but it needs the handoff folder, which is not in the repo). The written read (`data/analysis.csv`) is rewritten each month too. October's figures come from the Oct 28 report (Oct 1–27); the close-out on Nov 1 replaces them with the full month.

## Series compared (Briefings, Editorial tab)

"How the series and programs compare" sets every series and program side by side, worked out live in `js/briefings.js` (`seriesCompare`) from the same tagged posts the partner, series and industry filters use: posts, reach against each channel's median, median engagement rate, comments per post, reach trend (later half of the group's posts against the earlier half) and repost lift from `data/syndication.csv`. Series tags come from the ATM Kitchen board or the series named in the post; programs from the board. Groups with fewer than 10 posts are marked too few to judge. The weekly briefing reads it and turns clear gaps into patterns or experiments.

## Video (monthly)

The video section shows how far people watch each episode on atm.media and how visitors move through the episode pages, one calendar month at a time. `tools/video.py` loads a month into `data/video/` from four inputs: Vimeo's video report export for the month (Vimeo, Analytics, Videos, Export; the free plan includes it) and three GA4 pulls listed in the script's header. Run `python3 -I tools/video.py --month YYYY-MM --vimeo <export.csv> --pageviews <csv> --landing <csv> --referrers <csv>`.

- `videos.csv`: every Vimeo video with plays that month. `kind` is "episode" when the video is linked to an episode page (its title matches the page address, or `links.csv` links them), "site" for the site's background loops (`exclude.csv`), and "other" for review copies, social cuts, teasers and footage. Only episode videos count in the section's figures, because the others include the team's own review plays.
- `pages.csv`: every episode page: views, visits that began there from email links and from everything else (with their average length), moves to another page, its video and its tags.
- `journeys.csv`: moves from one page to another that start or end on an episode page (GA4 page referrer), with reloads left out.
- `tags.csv` (kept by hand): guest, company, program and series for each episode, with the basis for each tag (board item and date, link tags, title). The script lists episodes with 5 or more plays that have no tags yet; add them here. Industries come from `data/companies.csv` by company.

- `arrivals.csv`: visits that began on an episode page, by ATM channel group (sessions, page views, average length).
- `benchmarks.csv` (kept by hand): the published benchmarks the section compares against, with source, year and link. Change a row when a newer edition is published.
- `actions.csv`: video actions for the Actions view (kind, title, text), shown after the monthly priorities. The monthly video load rewrites them from the month's figures and the benchmarks; finished or disproved actions are dropped.

Visits from email links average a few seconds and rarely lead to a play, which fits email security software opening newsletter links; the section shows them separately and leaves them out of the episode table's visit counts.

## Search and top posts

- The "Top content" table in the posts section has a search box. Empty, the table shows the last 30 days; with words in it, the table looks through every post since May 21 and matches the person, subject, company, series, program and post text.
- Briefings, Client and partner proof has a Subject filter and a "Top posts" table. Subject is the person interviewed; for a post with several guests (two or more ATM Kitchen board items on one post) or no single guest, it is the event program (CES, the Upfronts, the Awards). `data/subjects.csv` (post_key,subject,note) overrides it for any post: post_key is the LinkedIn post id as `li:<id>` or the Instagram link as `ig:<url>`. Use it to name an event such as CES when the board item does not carry it.
- The top-posts table follows all four filters, shows at most 50 posts (by impressions or reach unless a header is clicked; the sort runs across every matching post before the cap), and switches between all time and 30 days.

## Subject-line tests (weekly, Fridays)

`data/newsletter/subject_tests.csv` holds every beehiiv A/B subject-line test (one row per line tested), written by the weekly newsletter refresh from get_post_stats. The Newsletter view of At a glance shows the latest test; Briefings, Editorial decisions shows every test, which gaps were large enough to trust (two-proportion test, 95 in 100) and how the styles compare inside the tests that tried them. Style: "names" lists two or more people or brands, "hook" is one idea (it may name one person), "event" leads with an event or a call to vote, and "title case"/"lowercase" mark capitalization tests. Opens are first-hour opens on the test sample, so they run below the send's final open rate.

## Social video (daily)

`data/sm/li_video.csv` (LinkedIn video analytics per post: length, views of 3 seconds or more, milliseconds watched) and `data/sm/ig_reels.csv` (Instagram Reels: average watch time, skip rate, views) come from the daily pull, from October 6. The Video section shows LinkedIn's average share watched (time watched per view divided by length) by length band, and Instagram's skip rate and watch time. Neither platform reports a completion rate, so the page never calls these completions. Only videos that match a published post in li_posts.csv or ig_posts.csv are shown, dated by the post: LinkedIn dates a video by its upload, which can come days before the post goes live. Videos with no matching post are counted in the card's source line until the post data catches up. LinkedIn links use urn:li:ugcPost:<post_id>.

## Email visits that look automated

Mail security scanners (Microsoft 365, Google and others) open every link in an email within minutes of delivery. GA4 counts each one as a visit from that email's link. `tools/email_flags.py` flags them from two GA4 pulls of email sources (see its docstring): a day, source and landing page is flagged when it has 20 or more sessions, under 3 seconds of engaged time per session, and half or more of its sessions with a known city come from towns that host cloud data centers (Ashburn, Boardman, Council Bluffs, Moses Lake, Des Moines, San Jose, Dublin, Amsterdam, Singapore and others). Flagged visits also bunch into the first hour after a send; the rule does not need that, but it is the clearest sign when checking by hand. The rule is cautious: some scanner traffic that stays longer than 3 seconds is not flagged.

- `data/ga4/email_flags.csv` (date,source,campaign,content,landing_page,sessions,avg_secs,datacenter_share) is rewritten by the weekly GA4 pull for the dates it covers.
- `data/ga4/email_sources.csv` (from,to,source,landing_page,probable_source,status,basis,noted) is edited by hand once the team settles the probable source of a burst. Status is "probable" until someone confirms it. First entry: Nov 25 to 27, the Joe Ligé episode, probable source Culture Hive Media Group distributing the episode (Matt, Dec 3).
- At a glance, Site: flagged visits come out of "Newsletter and email" and the landing pages for the 30-day window, and a card reports them with the probable source. Video: they come out of each episode page's email visits for the month, and the lede says how many and the probable source.
- The monthly close-out's site figures (data/monthly) report site sessions with and without flagged visits from December's close-out on. November's monthly tiles still include them.

- Email visit length is retired (Dec 28 2026). The flag catches the big bursts, but single scanner visits slip under it, so the average length of email visits, and email visit counts, overstate readers. The Video section shows visit length only for social, search and direct visits, and shows email visits as counts (flagged and not flagged). Judge the newsletter on beehiiv verified clicks.
- The scanner gauge, "Email visits per verified click" (At a glance, Newsletter): every email visit GA4 counts in the 30-day window, flagged or not, against beehiiv verified clicks on the sends in the same window. Near 1 means the visits are people; well above 1 means scanners, or other senders' email, are opening links.

## Mis-tag check (weekly)

A Monday scheduled task on Matt's Mac uses Chrome, signed in to LinkedIn, to search last week's posts that mention "At The Moment" and also name a guest, company or series ATM featured. Where the tag points to the separate "At The Moment" page instead of ATM's page (105562357), it adds a row to `data/mistags.csv` (found, post_date, poster, post_url, about, tag_points_to, fix, status; status `open`, `fixed` or `not a mis-tag`). It also records the other page's follower count in `data/mistags_meta.json` (`checked`, `other_page.url`, `other_page.followers` as {date, count}). The Actions tab lists open rows. The task never comments on, reacts to or messages anyone.

## Holiday and event weeks

The section after the 12-month charts sets each week that moves engagement across the industry against the same weekdays in the four weeks before it: holidays (US, plus Easter for the UK and Europe), late-summer vacations, and big industry weeks (CES, Cannes Lions, Advertising Week New York). It shows LinkedIn impressions a day, LinkedIn posts a day and the typical post (so posting less can be told apart from people being away), the typical Instagram post, the typical day on the site, and the newsletter click rate. A week fills in by itself once it has passed.

- `data/seasonal_weeks.csv` is the calendar, kept by hand: one row per week with dates, kind (holiday, summer, industry), what is typical with its source and year, and `atm_note` for anything ATM-specific that explains a week (a launch, automated email visits). Add next year's rows by the end of each year; take event dates from the organizer or `data/event_fit.csv`.
- `data/ga4/daily.csv` is GA4 sessions by day, less email visits that look automated. The weekly GA4 refresh pulls the last 35 days (fields date,sessions) and runs `python3 -I tools/ga_daily.py <pull.csv>`, after `tools/email_flags.py --write`.
- From December 2027, compare each week with the same week a year earlier as well. Supermetrics keeps only about a year of LinkedIn page history, so the repo's own daily files are the only record of earlier years.
- Monthly and weekly write-ups that cover one of these weeks should say how much of a change is the season, using this section, before calling it a problem.
