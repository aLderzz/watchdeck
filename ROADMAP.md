# Watchdeck roadmap

Status as of 29 December 2026 (0.11.0). See `CHANGELOG.md` for details of each phase.

## Completed

| Phase | What                                 | Highlights                                                                                                                                                 |
| ----- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Connect                              | API key checks, account and limits (`/status`)                                                                                                             |
| 2     | Search and detail pages              | Posters, backdrops, ratings from every source, cast, where to watch                                                                                        |
| 3     | Lists, watchlist, calendar           | Liked lists, watchlist with date banners, agenda/month calendar                                                                                            |
| 4     | Discover                             | Top picks, streaming Top 10s, trending, most watched, most anticipated                                                                                     |
| 5     | Person pages                         | Filmographies with your watched progress, "best you haven't seen"                                                                                          |
| 6     | Editing                              | Watchlist, mark watched (with dates), episode ticks, drop shows, like lists                                                                                |
| 7     | Bring your own MDBList               | Sign in with your MDBList API key (OAuth sign-in later removed); encrypted cookie sessions; per-user caches and region                                     |
| 8     | Play on Kodi                         | Start films and episodes in POV; several Kodi boxes                                                                                                        |
| 9     | Now playing                          | Bar with pause, stop, seek, subtitles, audio, next episode                                                                                                 |
| 10    | Phone-first                          | Bottom tab bar, D-pad Kodi remote, in-app trailers                                                                                                         |
| 11    | Phone polish                         | Tonight home, poster quick menu (long-press / ⋯), loading outlines, pull to refresh, library kept across restarts                                          |
| 12    | UI cleanup                           | Tidier posters and title pages, chips for filters, header hides on scroll, show posters in History, streaming-only "Where to watch"                        |
| —     | Real-device fixes (after Phase 12)   | Remote fits the phone screen; gesture-bar spacing on every page; subtitles work (POV started from Kodi's video queue)                                      |
| —     | Subtitles and Now playing            | Subtitle timing (±0.1 s / ±0.5 s, Reset); Subtitles and Audio as collapsible rows; short audio labels                                                      |
| —     | Show states                          | ✓ Watched / In progress / Caught up / New episode / New season tags; Home "New for you"; Calendar "Premieres" chip and "You're caught up" highlight        |
| —     | Pull to reload                       | Pull down reloads the app (new code, no MDBList calls); new versions auto-load in production; Resync moved to Settings                                     |
| 13    | Kodi add-on                          | Runs on the Kodi box itself; any local name on port 80; this box pre-filled; built-in TMDB token; home screen icon; Discover warms up; releases            |
| —     | New logo and Kodi screenshots        | Fanned deck of cards with a W on each (app, home screen and Kodi icon); four phone screenshots on the Kodi add-on's info page                              |
| —     | Ready to go public (part 1)          | MIT licence; README for outside users (history in CHANGELOG); "Alternative" start method removed                                                           |
| —     | Ready to go public (part 2)          | Kodi repository add-on; releases publish addons.xml and artwork to GitHub Pages, zips stay on Releases                                                     |
| —     | API key only                         | "Sign in with MDBList" (OAuth) removed from the app, the add-on settings and the docs                                                                      |
| —     | Trakt integration (0.4.0)            | Sign in with Trakt instead of MDBList; whole library, edits and calendar on Trakt; "Popular on" shelves from TMDB                                          |
| —     | Home screen and loading (0.5.0)      | "Add to home screen" guide on Home; "Still loading" note on slow pages; Trakt sign-in checked against the 1 February 2027 auth.trakt.tv rule               |
| —     | Customisable Discover (0.6.0)        | Shelf editor, public lists from Trakt and MDBList, filter shelves from TMDB; layouts saved per account on the box                                          |
| —     | Episode pages (0.7.0)                | Episode pages with still, synopsis, crew and guest stars; richer season list; Next up card; episode links from Now playing; Hide spoilers                  |
| —     | Episodes when MDBList is out (0.7.1) | Season lists come from TMDB, so they stay when MDBList can't answer; ticks pause with a note                                                               |
| —     | New Home page (0.8.0)                | Up next card, Continue watching row, Pick for tonight, Start a film; This week includes today                                                              |
| —     | No replay at the end (0.8.1)         | Watchdeck empties Kodi's video queue once POV's video plays, so a finished episode doesn't restart                                                         |
| —     | Fewer MDBList requests (0.9.0)       | Library cached until a change check says otherwise; "Out of date" line at the limit; no requests then                                                      |
| —     | Calendar days (0.9.1, 0.9.2)         | MDBList accounts date episodes by TMDB's air date, so evening US shows aren't a day late                                                                   |
| —     | Now playing links (0.9.3)            | Panel closes when the page changes; the poster opens the episode (or film) page                                                                            |
| —     | POV started like its menus (0.9.4)   | The add-on's service starts POV with RunPlugin (asked over JSONRPC.NotifyAll); the video queue is only a fallback for boxes without the add-on             |
| —     | Play front and centre (0.9.5)        | Play always shows (no box: "Add your Kodi box" sheet); "Airs …" when not out; big Play on episode pages; sticky Play bar on phones; red list buttons       |
| —     | MDBList usage (0.9.7)                | Usage card on Status (by cause, by hour, used elsewhere); "running low" line on Home; Discover kept on disk; daily shared charts; date refresh twice a day |
| —     | Customisable Home (0.10.0)           | Edit Home: move, rename or remove Home's sections; add Discover shelves (lists, charts, filters); one shared editor     |
| —     | One-tap + and full-screen player (0.11.0) | + on every poster with Undo; full-screen Now playing. Tested only against pretend services and a pretend Kodi |
| —     | Cast and info while watching (0.11.0) | Summary, cast, guest stars and actor screens in Now playing; live only, nothing on disk |
| —     | Black glass look, fewer taps (0.11.0) | Dark or light; five-section Home; one-page player; More page; poster Calendar; original remote layout. Tested only against pretend services and a pretend Kodi |
| —     | "I've watched this" (unreleased) | Whole show, up to a season or latest episode; changes made during an outage are saved on the box and sent later. Tested only against pretend services |
| —     | Missed-watch check (unreleased) | Opt-in; checks five minutes after something passes 80% on the box's Kodi that it was recorded, and adds it if not. Tested only against pretend services |

## Remaining

**To test now (playback doesn't use MDBList):**

- Missed-watch check on the Pi: turn it on, finish an episode in POV, open Watchdeck five minutes later and look at
  Settings › Missed watches. Then again with the internet off as the episode passes 80%.
- "I've watched this" with a real MDBList and Trakt account: a long show in one go, Undo, "When it aired",
  and a change made with the internet off.
- Black glass look on a real phone: scrolling stays smooth, the hold-down menu on an iPhone, posters
  growing into their pages, "Match phone", and the server's memory on the Pi.
- One-tap + and the full-screen player on a real phone, Kodi, Trakt account (tried on a phone with
  a real MDBList account, 29 December 2026; not yet on a real Kodi box).
- Cast and info with a real video from POV, including Kodi's own cast list while TMDB can't be reached.
- 0.9.5 on the phone: Play on episode pages, the sticky Play bar (it sits above Now playing
  while something plays), the "Add your Kodi box" sheet in a browser with no box, and the bigger
  Play buttons on Continue watching, Up Next and the season lists.
- 0.9.3, once released: the episode line and the poster in Now playing open the episode page, with
  the panel open or closed.
- 0.9.4 on the box: a finished episode no longer starts again (0.8.1 didn't fix it), subtitles
  still switch, Next episode works, and Stop (early and late) shows no "Playback failed".
- Done: the "Out of date" line shows on Home while MDBList's limit is used up (seen on the phone,
  17 December 2026).

**To test with real MDBList data:**

- 0.9.0: POV or the MDBList site marking something watched shows up within 5 minutes.
- 0.9.7: after a day of use, the usage card on Status shows where requests went. Tested with a
  fake MDBList: a restart now costs 1 request (the change check) instead of about 30. If "Used
  elsewhere" is large, look at POV's MDBList sync or a dev server left running on the same key.
  Possible next cut if Discover charts still dominate: TMDB "Popular on" shelves instead of
  MDBList's Top 10s (changes content, so the owner's call).
- 0.9.1/0.9.2: evening US shows land on the right Calendar day.
- 0.8.0 Home: real artwork, the pick's ranking and "why" lines, the film row's services, Hide
  spoilers on the Up next card, a Trakt account.

**Episode pages (0.7.0): built, and tested by the owner on the dev server (17 December 2026).**
Unverified: on the Kodi box, with a Trakt account, and the Now playing link to the episode while
something is really playing. Not planned: per-season rating charts and the dates you watched each
episode (the owner wasn't bothered).

**Customisable Discover (0.6.0): released, and tested by the owner on the dev server with a real
MDBList account (17 December 2026).**
Discover only (Home later if wanted).

- Shelf editor (`/discover/edit`, also from Settings; Done bar above the tab bar): add, remove,
  rename, reorder; per-shelf films/shows/both, hide watched, hide watchlisted, how many. Layouts
  saved per account in `DATA_DIR/discover-layouts.json`; new accounts get the old shelves. Up to 20.
- Public lists ("Find lists"; `/api/lists`, `server/public-lists.ts`): search, Trakt's trending and
  popular lists or MDBList's top lists, and pasted trakt.tv or mdblist.com links. Every account can
  use Trakt's public lists (MDBList accounts via the built-in Trakt app's ID, no sign-in); MDBList's
  only for MDBList accounts. A shelf doesn't like the list.
- Filter shelves ("Filters"; `getFiltered` in `tmdb.ts`): genre, decade, service, popular/top
  rated/newest, films/shows/both chosen in the tab, from TMDB only.
- Unverified: the whole feature on the Kodi box and with a Trakt account.

**Trakt integration: done** in 0.4.0 (17 December 2026). MDBList sits behind a provider interface;
Sign in with Trakt (device code, sign-ins saved on the box); the whole library on Trakt, plus
"Popular on" shelves from TMDB. Tested by the owner with a real Trakt account on the dev server;
not yet tried on the Kodi box.

Trakt's 1 February 2027 rule (sign-in only on auth.trakt.tv) checked in 0.5.0: device code,
token refresh and sign-out already use auth.trakt.tv. The verified-GitHub rule (1 January 2027)
is done on the owner's Trakt account.

**Customisable Home (0.10.0): built 19 December 2026, tested with a fake MDBList at phone size.**

- Edit Home (`/home/edit`, also from Settings) uses the same editor as Discover
  (`components/ShelfEditor.svelte`). Home's own sections are shelves with `source.kind: 'home'`,
  so they move and rename like any shelf; Continue watching and Start a film also have a length.
- Home layouts sit in `DATA_DIR/discover-layouts.json` under `home` (Discover's stay under
  `layouts`); new accounts get Home as it was. Saved with `POST /api/home/layout`.
- Discover's shelf loading moved to `server/shelf-views.ts`, and its drawing to
  `components/discover/ShelfBlock.svelte`, so both pages share them.
- Unverified: on the phone and the Kodi box, with real MDBList data, and with a Trakt account.

**Parked: wider Trakt access.** Opening the built-in Trakt app to everyone needs Production
access (privacy policy, attribution notice, Trakt's review). Not needed while there are fewer
than 16 users: the owner and up to 16 invited people can sign in with the built-in app.

Going public: done 17 December 2026. This repo started fresh at v0.3.0 (earlier history is in a
private archive); installing from the Watchdeck repository and an automatic update (0.3.1 to
0.3.2) both work on the owner's CoreELEC box.

Later:

1. **Full app install (PWA), parked:** the home screen shortcut and its guide are done (0.5.0). A
   one-tap Install button and an offline shell need HTTPS (e.g. Tailscale or a reverse proxy with
   a certificate). A service worker caches app code, so pull-to-reload should then also check for
   a new worker and switch to it.
2. **Access from outside the home:** not a priority. Would need HTTPS and a way in (e.g. Tailscale).

## Half-finished or unverified

- **Kodi add-on, unverified:** the 64-bit build has never run on a real Raspberry Pi 4 (no Pi to
  test on); the add-on's icon, background, screenshots and settings buttons haven't been seen on
  the TV yet. (The release workflow built v0.2.0 and v0.2.1 before the fresh start.)
- **Node 22** (the last Node with a 32-bit ARM build, for CoreELEC Amlogic-ng) is supported until
  April 2027. Before then, move to a 64-bit CoreELEC build if the box gets one.
- **Bug, parked (17 December 2026):** pressing Stop soon after playback starts can show Kodi's "Playback failed"
  dialog.
  - Suspected cause: POV treats an early stop as a bad source.
  - Untested: whether a stop after a few minutes, or a stop in POV itself, does the same.
  - Likely cause (Kodi 21 source): Kodi waits on the queued plugin:// item, POV never resolves it,
    and once POV exits Kodi counts the item as failed (its playlist timeout is 20 s). 0.9.4 no
    longer queues anything on boxes with the add-on. Retest.
- **Replay at the end, 0.9.4 not yet confirmed on the box:** 0.8.1 (empty the queue once the
  video plays) didn't stop it on 0.9.2. POV 6 always plays with its own Player().play and never
  calls setResolvedUrl, and Player.play resets Kodi's queue position to -1 without emptying the
  queue, so Kodi's "play next" at the end lands on Watchdeck's item again. 0.9.4 starts POV with
  RunPlugin through the add-on's service instead. Why the 0.8.1 clean-up didn't run is unknown:
  watchdeck.log now says when it empties the queue.
- **Not yet seen on real data:** the "New season" label. Nothing on the owner's list has aired a new
  season within the last 3 weeks.
- **Not yet confirmed on the real phone or Kodi:**
  - Pull down to reload, and Settings › Resync with MDBList.
  - Remote layout after the fit-to-screen fix.
  - Trailer full screen and landscape.
  - D-pad hold-to-repeat feel.
  - Next episode and audio track switching from the bar.
  - Home "New for you" and the Calendar premieres highlight.
  - The "Add to home screen" guide and the shortcut it makes (0.5.0), on Android and iPhone.
  - The "Still loading" note on a slow first load (0.5.0).
