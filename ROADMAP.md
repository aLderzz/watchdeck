# Watchdeck roadmap

Status as of 17 December 2026 (Phase 13). See `CHANGELOG.md` for details of each phase.

## Completed

| Phase | What                               | Highlights                                                                                                                                          |
| ----- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Connect                            | API key checks, account and limits (`/status`)                                                                                                      |
| 2     | Search and detail pages            | Posters, backdrops, ratings from every source, cast, where to watch                                                                                 |
| 3     | Lists, watchlist, calendar         | Liked lists, watchlist with date banners, agenda/month calendar                                                                                     |
| 4     | Discover                           | Top picks, streaming Top 10s, trending, most watched, most anticipated                                                                              |
| 5     | Person pages                       | Filmographies with your watched progress, "best you haven't seen"                                                                                   |
| 6     | Editing                            | Watchlist, mark watched (with dates), episode ticks, drop shows, like lists                                                                         |
| 7     | Bring your own MDBList             | Sign in with your MDBList API key (OAuth sign-in later removed); encrypted cookie sessions; per-user caches and region                              |
| 8     | Play on Kodi                       | Start films and episodes in POV; several Kodi boxes                                                                                                 |
| 9     | Now playing                        | Bar with pause, stop, seek, subtitles, audio, next episode                                                                                          |
| 10    | Phone-first                        | Bottom tab bar, D-pad Kodi remote, in-app trailers                                                                                                  |
| 11    | Phone polish                       | Tonight home, poster quick menu (long-press / ⋯), loading outlines, pull to refresh, library kept across restarts                                   |
| 12    | UI cleanup                         | Tidier posters and title pages, chips for filters, header hides on scroll, show posters in History, streaming-only "Where to watch"                 |
| —     | Real-device fixes (after Phase 12) | Remote fits the phone screen; gesture-bar spacing on every page; subtitles work (POV started from Kodi's video queue)                               |
| —     | Subtitles and Now playing          | Subtitle timing (±0.1 s / ±0.5 s, Reset); Subtitles and Audio as collapsible rows; short audio labels                                               |
| —     | Show states                        | ✓ Watched / In progress / Caught up / New episode / New season tags; Home "New for you"; Calendar "Premieres" chip and "You're caught up" highlight |
| —     | Pull to reload                     | Pull down reloads the app (new code, no MDBList calls); new versions auto-load in production; Resync moved to Settings                              |
| 13    | Kodi add-on                        | Runs on the Kodi box itself; any local name on port 80; this box pre-filled; built-in TMDB token; home screen icon; Discover warms up; releases     |
| —     | New logo and Kodi screenshots      | Fanned deck of cards with a W on each (app, home screen and Kodi icon); four phone screenshots on the Kodi add-on's info page                       |
| —     | Ready to go public (part 1)        | MIT licence; README for outside users (history in CHANGELOG); "Alternative" start method removed                                                    |
| —     | Ready to go public (part 2)        | Kodi repository add-on; releases publish addons.xml and artwork to GitHub Pages, zips stay on Releases                                              |
| —     | API key only                       | "Sign in with MDBList" (OAuth) removed from the app, the add-on settings and the docs                                                               |
| —     | Trakt integration (0.4.0)          | Sign in with Trakt instead of MDBList; whole library, edits and calendar on Trakt; "Popular on" shelves from TMDB                                   |
| —     | Home screen and loading (0.5.0)    | "Add to home screen" guide on Home; "Still loading" note on slow pages; Trakt sign-in checked against the 1 February 2027 auth.trakt.tv rule        |

## Remaining

**In progress: customisable Discover (0.6.0).** Planned 17 December 2026, Discover only (Home later
if wanted).

- Step 1, done on the branch: shelf editor (`/discover/edit`, also from Settings): add, remove,
  rename, reorder; per-shelf films/shows/both, hide watched, hide watchlisted, how many. Sources:
  the built-in shelves and your own or liked lists. Layouts saved per account in
  `DATA_DIR/discover-layouts.json`; new accounts get the old shelves. Up to 20 shelves.
- Step 2, done on the branch: public lists ("Find lists" tab; `/api/lists`, `server/public-lists.ts`).
  Search, Trakt's trending and popular lists or MDBList's top lists before you type, and a pasted
  trakt.tv or mdblist.com link. Every account can use Trakt's public lists (MDBList accounts read
  them with the built-in Trakt app's ID, no sign-in); MDBList's public lists only for MDBList
  accounts (they need an API key). A shelf doesn't like the list. Caches are shared between
  accounts. MDBList's `/lists/search`, `/lists/top` and `/lists/<user>/<slug>` shapes checked
  against the real API (17 December 2026). Trakt's list endpoints not yet tried for real: a local
  `.env` needs `TRAKT_CLIENT_ID` for MDBList accounts to see Trakt lists.
- Step 3: TMDB filter shelves (genre, decade, service).
- Bump to 0.6.0 when all three are in, so 0.5.0 can be released first.
- Unverified: MDBList's `/lists/user` (your own lists) response shape, and Trakt's
  `/users/me/lists`, against real accounts.

**Trakt integration: done** in 0.4.0 (17 December 2026). MDBList sits behind a provider interface;
Sign in with Trakt (device code, sign-ins saved on the box); the whole library on Trakt, plus
"Popular on" shelves from TMDB. Tested by the owner with a real Trakt account on the dev server;
not yet tried on the Kodi box.

Trakt's 1 February 2027 rule (sign-in only on auth.trakt.tv) checked in 0.5.0: device code,
token refresh and sign-out already use auth.trakt.tv. The verified-GitHub rule (1 January 2027)
is done on the owner's Trakt account.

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
