# Watchdeck

Your [MDBList](https://mdblist.com) library on your phone, playing on your Kodi box.

Watchdeck is a phone-first web app for films and TV. It shows what's next in the shows you watch,
your watchlist, a release calendar and recommendations, and starts playback on Kodi with one tap.
It runs as a Kodi add-on on the box itself, so there's nothing else to host: open the box's address
on your phone over home Wi-Fi.

## What it does

- **Home:** new episodes of shows you're caught up on, Continue watching, out today and this week.
- **Discover:** picks based on what you've watched, streaming Top 10s, trending and most anticipated.
- **Calendar:** new episodes, premieres and film releases for your watchlist and shows.
- **Title, show and person pages:** ratings from every source, cast, where to stream, trailers.
- **Tracking:** watchlist, mark watched, episode ticks and history, all saved to your MDBList account.
- **Play on Kodi:** one tap starts a film or episode; a Now playing bar with pause, seek, subtitles
  (including timing), audio tracks and next episode; and a full remote with a D-pad and keyboard.

## Requirements

- **A Kodi box on ARM:** CoreELEC (Amlogic-ng, 32-bit) or LibreELEC 12 on a Raspberry Pi 4 (64-bit;
  not yet tested on a real Pi). Kodi 21 is what it's tested on.
- **An MDBList account.** Watchdeck keeps no data of its own: tracking and lists live in MDBList.
  Sign in with your MDBList API key (mdblist.com › Preferences › API).
- **Kodi's web control on:** Settings › Services › Control › **Allow remote control via HTTP**.
  The add-on reads the port and login from Kodi itself.
- **For instant play: the POV add-on.** Play buttons currently work only with
  [POV](https://github.com/kodifitzwell/repo), which you install and set up yourself. Everything
  else works without it.

## Install

Install the Watchdeck repository once; Kodi then installs Watchdeck and keeps it up to date by
itself (it checks once a day).

1. In Kodi: Settings › System › Add-ons › turn on **Unknown sources**.
2. Settings › File manager › **Add source**, enter `https://alderzz.github.io/watchdeck/` and name
   it `watchdeck`.
3. Settings › Add-ons › **Install from zip file** › `watchdeck` ›
   `repository.watchdeck-<version>.zip`.
4. Add-ons › **Install from repository** › Watchdeck repository › Services › **Watchdeck** ›
   Install.
5. On your phone, on the same Wi-Fi, open `http://<box name>.local` (for example
   `http://coreelec.local`) or the box's IP address. The add-on's settings have a **Show the address
   to open** button if you're not sure.
6. Sign in with your MDBList API key. This box is already set up for playback.

In Chrome on Android, **Add to Home screen** gives Watchdeck its own icon.

Without the repository: download `service.watchdeck-<version>.zip` from
[Releases](https://github.com/aLderzz/watchdeck/releases), copy it to the box and use **Install from
zip file**. Updates then need the same steps each time (settings and sign-ins are kept).

## Settings in Kodi

Add-ons › My add-ons › Services › Watchdeck › Configure:

- **TMDB token:** the zip has one built in; enter your own (themoviedb.org › Settings › API, the
  "API Read Access Token") to use that instead.
- **Port:** 80 by default, so the address needs no `:number`. If something else uses 80, Watchdeck
  moves to 8095 and shows a notice.
- **Address override:** pin one address if your network's names aren't recognised.
- **View log:** shows Watchdeck's log if something goes wrong.

## Privacy

- Your MDBList API key is encrypted into a cookie on your phone; the box keeps only a random
  key to decrypt it, made on first run.
- Caches (artwork details, ratings) live in Kodi's add-on data folder. Nothing is sent anywhere
  except to MDBList, TMDB and your own Kodi (and YouTube, when you play a trailer).

## Development

Watchdeck is a SvelteKit app (TypeScript, Svelte 5, Tailwind CSS). It can also run on a PC for
development; the add-on runs the same build on the box with its own Node runtime. History of how it
was built is in [CHANGELOG.md](CHANGELOG.md) and what's next in [ROADMAP.md](ROADMAP.md).

### Build and run

Requires Node.js LTS (`winget install OpenJS.NodeJS.LTS`).

```powershell
npm install              # first time only
copy .env.example .env   # then fill in your keys
npm run dev              # dev server at http://localhost:5173
```

Other scripts:

| Command                      | What it does                                    |
| ---------------------------- | ----------------------------------------------- |
| `npm run build`              | Production build into `build/`                  |
| `npm run kodi:zip`           | Kodi add-on zip into `dist/` (after a build)    |
| `node --env-file=.env build` | Run the production build (port 3000 by default) |
| `npm run check`              | TypeScript / Svelte type check                  |
| `npm run lint`               | Prettier + ESLint checks                        |
| `npm run format`             | Auto-format all files                           |

Project layout: pages live in `src/routes/`, shared code in `src/lib/`, and anything that must stay server-side (API keys, MDBList/TMDB calls) goes in `src/lib/server/` — SvelteKit refuses to bundle that folder into browser code.

### Configuration

Needs a gitignored `.env` file — copy `.env.example`:

- `TMDB_READ_TOKEN` — the "API Read Access Token" from your TMDB account API settings (not the short API key)
- `SESSION_SECRET` — a long random string that encrypts sign-in cookies. Generate one in PowerShell: `[Convert]::ToBase64String((1..32 | % { [byte](Get-Random -Max 256) }))`

The app doesn't read `MDBLIST_API_KEY`: everyone signs in by pasting their own MDBList API key. Keeping it in `.env` is harmless and handy for test scripts.

When running the production build behind a different address, set `ORIGIN` (e.g. `ORIGIN=https://watchdeck.example.com`), or sign-in forms are rejected as cross-site.

### Releasing

Bump `version` in `package.json`, merge, then push a matching tag (`git tag v0.3.0` then
`git push origin v0.3.0`). The **Kodi add-on release** workflow then:

- builds the add-on zip, with the `TMDB_READ_TOKEN` repository secret built in;
- builds the repository zip and a `.sha256` beside each zip (`npm run kodi:repo`);
- publishes them as a GitHub release;
- publishes `addons.xml`, artwork and the repository zip to GitHub Pages, so boxes see the new
  version within a day.

Kodi refuses a changed zip with the same version, so every release needs a new version. Bump the
version in `kodi-repository/addon.xml` only when the repository add-on itself changes.

One-time setup: the `TMDB_READ_TOKEN` secret; Settings › Pages › Source: **GitHub Actions**; and
under Settings › Environments › `github-pages`, a deployment rule for tags `v*` (GitHub allows only
`main` at first).

To build locally instead: `npm run build`, `npm run kodi:zip` (takes the token from `.env`), then
`npm run kodi:repo` (writes `dist/pages/`).

## Licence

[MIT](LICENSE).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Ratings, list and watch-tracking data via MDBList. Streaming availability data from JustWatch (via TMDB).
