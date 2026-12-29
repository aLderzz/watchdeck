# Watchdeck: notes for Claude

Personal, **phone-first** web app with a Trakt-like UI. Your library, watch tracking and lists come
from **MDBList**; artwork, details and people come from **TMDB**; playback goes to **Kodi** via the
**POV** add-on. The owner tracks with MDBList (not Trakt), doesn't rate titles, and the default region
is GB. Design for a phone first; desktop is secondary.

## Stack

- SvelteKit 3 + **Svelte 5 runes** (`$state`, `$derived`, `$effect`, `$props`, snippets), TypeScript.
- Tailwind CSS 4 (via `@tailwindcss/vite`; styles in `src/routes/layout.css`), `adapter-node`.
- No runtime dependencies beyond SvelteKit. Ask before adding any.
- Node 26. Windows dev machine (PowerShell; Git Bash available).

## Folders

```
src/
  hooks.server.ts      sign-in gate, runs each request inside the viewer's session
  env.ts               typed env vars
  lib/                 shared (browser + server): types, pure helpers, client state
    *.svelte.ts        client stores (nowplaying, quick menu, toast)
    components/        UI; calendar/ and discover/ subfolders
    server/            server-only: API clients, caches, sessions, Kodi
  routes/              pages (+page.server.ts loads data) and api/ endpoints
cache/                 JSON cache files (gitignored)
static/                static assets
```

Import shared code with `#lib/...` (package.json `imports`), e.g. `import { x } from '#lib/library.ts'`.
Inside `lib/server` files, sibling imports are relative (`./cache`).

## Data: there is no database

All user data lives in MDBList; Watchdeck stores nothing of its own except:

- **Cookies** (AES-256-GCM sealed with `SESSION_SECRET`):
  - `watchdeck_session`: `{ v, uid, name, cred }`, where cred is the pasted MDBList API key
    (`{ kind: 'key', key }`) or a Trakt sign-in id (`{ kind: 'trakt', sid }`). There is no
    "Sign in with MDBList" (OAuth): it was removed.
  - `watchdeck_trakt_pending` (path `/welcome`): the waiting Trakt device code, during sign-in.
  - `watchdeck_region`: region code.
  - `watchdeck_spoilers`: `hide` when Settings › Hide spoilers is on (0.7.0); absent means off.
  - `watchdeck_kodi`: Kodi boxes (max 5, logins included), default box, and prefs
    `sources: pov|auto|list`.
- **Trakt sign-ins** (`providers/trakt/signins.ts`): `DATA_DIR/trakt-signins.json` (default
  `./data`, gitignored), sealed with `SESSION_SECRET`, mode 600. Tokens live here, not in cookies,
  because each refresh replaces the refresh token. Never log them.
- **Caches** (`src/lib/server/cache.ts`, `disk-cache.ts`):
  - `cached(key, ttl, fn)`: in memory. Shares in-flight requests, remembers errors for 2 min.
  - `cachedKept(key, ttl, fn)`: also kept in `cache/library.json` (up to 7 days as a fallback), so it
    serves straight after a restart. Values must be plain JSON.
    **Bump the key version (e.g. `upnext:v2`) when the stored shape changes.**
  - `cachedOnDisk(store, key, ttl, fn)`: JSON stores `cache/mdblist-ratings.json` (7 d) and
    `cache/tmdb-facts.json` (14 d), plus `tmdb-people.json`.
  - Per-user keys use `userPrefix()` (`u<uid>:` for MDBList, `t<uid>:` for Trakt). Library data is cached
    for a day (0.9.0); the **change check** (`freshness.ts`) refetches it sooner: on page loads, at most
    every 5 min, one `lastActivities()` request says which parts changed, and date-based parts (Up Next,
    upcoming, calendar) refresh every 6 h and at the day change. Map new library keys in its `AFFECTS`.
  - `invalidate(prefix)` marks entries for refetching but keeps the old answer: if the refetch fails
    (e.g. a 429), `cached` serves the last good answer and `staleNotice()` drives the layout's
    "Out of date" line. `forget(prefix)` drops everything (sign-out). The MDBList client stops sending
    requests while the daily limit is used up.

## Architecture conventions

- **Sessions:** `hooks.server.ts` wraps each request in AsyncLocalStorage. Server code calls
  `viewer()`, `region()` and `userPrefix()` instead of passing the user around.
  - Signed-out visitors go to `/welcome?to=…`; `/api/*` returns 401 JSON instead.
- **Loading data:** `+page.server.ts` loads wrap calls in `check(fn)`, which returns
  `{ ok: true, data } | { ok: false, message }`. Pages show errors inline instead of crashing.
  The layout load returns `user`, `kodi` (box names only, never logins) and `showStates`.
- **Tracking providers** (`server/providers/`): `provider()` returns the signed-in account's
  `TrackingProvider` (interface in `providers/provider.ts`). Each account uses one provider, chosen
  by its credential kind: MDBList or Trakt (no syncing between them).
  - Providers return Watchdeck's own shapes and don't cache. `library.ts`, `edit.ts`,
    `calendar.ts` and `discover.ts` do the caching and shared logic, and never call a service directly.
- **MDBList** (`server/providers/mdblist/`: `client.ts` HTTP, `convert.ts` shapes, `edit.ts`):
  - Use it only for tracking, lists and ratings; display data comes from TMDB.
  - Requests are concurrency-limited. Up Next pages through results with `offset` (100 per page).
- **Trakt** (`server/providers/trakt/`): device-code sign-in (`auth.ts`, `device.ts`; the
  Welcome page polls `POST /welcome/trakt`), all OAuth on `auth.trakt.tv`, no client secret.
  `client.ts` sends `trakt-api-version: 2`, `trakt-api-key` and the bearer token, refreshes tokens
  with less than a day left (one refresh at a time per sign-in) and retries once after a 401.
  Built-in app: `TRAKT_CLIENT_ID` (repo variable, built into the zip's `defaults.json`); people can
  paste their own app's ID.
  - Library calls take TMDB ids where Trakt allows (`/sync/*`); the rest look up Trakt's id once
    (`ids.ts`, disk store `trakt-titles`, 7 d, which also holds Trakt's rating for title pages).
  - Posters always come from TMDB (Trakt's rules: don't keep its artwork). No streaming Top 10s on
    Trakt: Discover shows TMDB "Popular on <service>" shelves instead (`getPopularOn`).
- **TMDB** (`server/tmdb.ts`): the raw title is cached once (`tmdb:raw:v1`) and normalised per region.
- **API routes** (`routes/api/**`): POST endpoints accept **JSON only** (anything else gets 415),
  so another site's form can't trigger them. Validate every field (see `parse` in
  `api/kodi/control`).
- **Kodi** (`server/kodi.ts`): JSON-RPC over HTTP with Basic auth and a 5 s timeout.
  - The server talks to Kodi; the phone never does.
  - Start (0.9.4): on boxes with the Watchdeck add-on, `JSONRPC.NotifyAll` asks its service to run
    `RunPlugin(<POV url>)`, as POV's own menus do. POV never resolves a queued `plugin://` item (it
    plays the stream itself), so starting from the queue made Kodi replay it at the end.
    `Addons.ExecuteAddon` opens a video add-on as a folder: don't use it.
  - Fallback for other boxes: `Playlist.Clear`/`Add` on playlist 1, then `Player.Open {playlistid:1}`
    (may time out while POV works), and the queue is emptied once the video plays.
    Opening a bare `plugin://` file puts it in the _music_ player, which loses subtitles.
  - POV URLs: `?mode=play_media&mediatype=movie|episode&tmdb_id=…[&season&episode]`; next unwatched
    episode of a show: `?mode=smart_play_media&tmdb_id=…`.
  - No JSON-RPC call for subtitle delay: send `Input.ExecuteAction subtitledelayplus|minus`
    (0.1 s each).
- **Show states:** `getShowStates()` gives `progress | new-season | new-episode` for unfinished shows.
  "New" (`freshness()` in `lib/library.ts`) means the next episode aired after you last watched,
  within `FRESH_DAYS` (21).
- **UI:**
  - Colours and fonts are theme tokens in `layout.css` (`page`, `glass`, `ink`, `ink-soft`, `play`, `selected`…, light and dark): use
    those, not Tailwind's palette.
  - Bottom `TabBar` on phones (Home, Discover, Search, Calendar, Remote, More, with icons); the Now playing bar
    (`components/nowplaying/`) sits above it. Heights: `--tabs` and `--mini`.
  - Cast and info is live only: `server/now-info.ts` holds the title on screen per Kodi box, in
    memory. Don't cache its actor or guest star calls, and don't add cast to `/api/kodi/now`.
  - Now playing's screens are shallow history entries (`page.state.now`, `lib/player.svelte.ts`), so
    Back closes them.
  - `WatchlistButton` is the one-tap +. Its state is `lib/watchlist.svelte.ts`, from the layout's
    `marks`: a page's own data must not be called `marks`.
  - Respect `env(safe-area-inset-bottom)`.
  - Use SVG icons, not emoji (emoji render inconsistently, e.g. blue on Windows).
  - Use `Chip` for toggles. `PageHeader` hides its description and Refresh on phones
    (pull-to-refresh replaces them). Pull-to-refresh runs the change check and reloads; it must never
    force a full resync (that's Settings only, so it can't happen by accident).
  - `/remote` must fit the screen with no scrolling (the layout's `fitScreen`).
- **Comments:** explain _why_ (the owner is new to app development); note the phase a feature came
  from.

## Commands

```powershell
npm run dev                 # http://localhost:5173
npm run dev -- --host       # reachable from the phone on the LAN (firewall rule "Watchdeck dev", port 5173)
npm run check               # svelte-check: types (must be 0 errors, 0 warnings)
npx eslint src              # lint
npx prettier --check --end-of-line auto src   # format check (CRLF checkouts otherwise warn)
npm run build               # production build into build/
# Run the build locally (ORIGIN is required, or form posts get 403):
$env:ORIGIN='http://localhost:5199'; $env:PORT='5199'; node --env-file=.env build
```

- **Trying a branch:** `npm run try:pretend` (made-up data) or `npm run try:real` (tokens from `.env`)
  builds it and opens it on http://localhost:5199. Add `-- --tailscale` for a phone, or `-- --wifi`
  (pretend only). Ask the owner before opening it to the network.
- **No automated test suite.** Verify with check, lint and build, then exercise the built app:
  - Use headless Chrome over the DevTools protocol at phone size (390×844, touch on).
  - Use `dev/fake-kodi.mjs` for playback, and `dev/fake-services.mjs` for Trakt, MDBList and TMDB.
  - Sign in by POSTing an API key to `/welcome?/key`.
  - Real-device checks (phone, Kodi 21.3 on CoreELEC) are done by the owner.
- **Production cookies are Secure:** over plain HTTP on the LAN, use the dev server.

## Testing before main

1. Open a pull request: the **Checks** workflow runs check, eslint, prettier and the build.
2. The owner tries it on their phone (`npm run try:pretend`, then `npm run try:real`).
3. If it touches Kodi: **Actions › Kodi test build › Run workflow** on the branch, then install the
   zip from the pre-release on one box. Its version (e.g. `0.12.0~beta7`) is below the real 0.12.0,
   so that box updates itself after the release. Other boxes are never offered it.
4. Merge once the owner says so, then release.

## Releasing (the README no longer covers development)

- Bump `version` in `package.json` (Kodi refuses a changed zip with the same version) and merge.
  Then the owner runs **Actions › Kodi add-on release › Run workflow** on `main`, which tags
  `v<version>` itself. (Claude's cloud sessions can't push tags; pushing a matching tag also
  works from a PC.)
- The **Kodi add-on release** workflow builds the zip (with the `TMDB_READ_TOKEN` secret built in),
  runs `npm run kodi:repo`, publishes the release (zips + `.sha256`) and deploys `dist/pages` to
  GitHub Pages, so boxes with `repository.watchdeck` update within a day.
- Bump `kodi-repository/addon.xml`'s version only when the repository add-on itself changes.
- Locally: `npm run build`, `npm run kodi:zip` (token from `.env`), `npm run kodi:repo`.
- Setup for a fresh `.env`: copy `.env.example`; `SESSION_SECRET` in PowerShell:
  `[Convert]::ToBase64String((1..32 | % { [byte](Get-Random -Max 256) }))`.

## Config (`.env`, gitignored; template in `.env.example`)

- `TMDB_READ_TOKEN`, `SESSION_SECRET` (32+ chars; changing it signs everyone out).
- `TRAKT_CLIENT_ID` (optional): the built-in Trakt app. `DATA_DIR` (optional): saved sign-ins.
- `MDBLIST_API_KEY` is only for test scripts.
- **Never read or print `.env`**; scripts load it with `node --env-file=.env`.
- Keep hosts, IPs and credentials out of code.

## Workflow

- Plan first for anything beyond a small change; wait for the owner's OK.
- Work on a branch; commit small and in the imperative mood; push the branch.
- Leave Claude session links out of commit messages and PR descriptions (no `Claude-Session:` line, no
  claude.ai/code/session link). The repo is public and only the owner can open them.
- Ask before merging to main.
- With user-facing changes, update `CHANGELOG.md` and the README's **Upcoming** list (keep it short; the
  owner wants it kept current as features land or get planned).

### Session routine (one feature per session)

- **Start:** when the owner names a new feature, first read `ROADMAP.md`, check `git status` and
  that `main` is up to date with GitHub, then propose a short plan. Once it's approved, create a
  branch for it.
- **Wrap up:** when the owner says "wrap up":
  1. Make sure check, lint and build pass, and that everything is committed and pushed.
  2. Update `CHANGELOG.md`, the README's Upcoming list and `ROADMAP.md` (done, remaining, unverified).
  3. Save anything non-obvious to memory.
  4. Ask before merging to main.
  5. Finish by confirming the working tree is clean and synced, so the session can be archived.

## Known open items

- Stopping playback can show Kodi's "Playback failed" dialog. Likely the queued item Kodi waited on
  (see Kodi above); retest with 0.9.4.
- Parked: wider Trakt access (Production approval) while under 16 users.
- Later: full app install (PWA: Install button, offline shell), which needs HTTPS, and hosting that
  can still reach Kodi at home. The home screen guide (0.5.0) covers the shortcut meanwhile.
