# Watchdeck

Your [Trakt](https://trakt.tv) or [MDBList](https://mdblist.com) library on your phone, playing on your Kodi box.

Watchdeck is a phone-first web app for films and TV. It shows what's next in the shows you watch,
your watchlist, a release calendar and recommendations, and starts playback on Kodi with one tap.
It runs as a Kodi add-on on the box itself, so there's nothing else to host: open the box's address
on your phone over home Wi-Fi.

## What it does

- **Home:** new episodes of shows you're caught up on, Continue watching, out today and this week.
- **Discover:** picks based on what you've watched, streaming Top 10s (MDBList) or what's popular on
  each service (Trakt), trending and most anticipated. Arrange the shelves yourself and add your own
  lists, public lists from Trakt or MDBList, or genre, decade and service filters.
- **Calendar:** new episodes, premieres and film releases for your watchlist and shows.
- **Title, show and person pages:** ratings from every source, cast, where to stream, trailers.
- **Episode pages:** still, synopsis, rating, director, writer and guest stars for every episode, with
  a Next up card on show pages and an optional spoiler blur for episodes you haven't seen.
- **Tracking:** watchlist, mark watched, episode ticks and history, all saved to your Trakt or MDBList account.
- **Play on Kodi:** one tap starts a film or episode; a Now playing bar with pause, seek, subtitles
  (including timing), audio tracks and next episode; and a full remote with a D-pad and keyboard.

## Requirements

- **A Kodi box on ARM:** CoreELEC (Amlogic-ng, 32-bit) or LibreELEC 12 on a Raspberry Pi 4 (64-bit;
  not yet tested on a real Pi). Kodi 21 is what it's tested on.
- **A Trakt or MDBList account.** Tracking and lists live there, not in Watchdeck.
  - **Trakt:** press "Sign in with Trakt" and enter the code it shows at Trakt's activate page.
  - **MDBList:** sign in with your MDBList API key (mdblist.com › Preferences › API).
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
- A Trakt sign-in is saved encrypted on the box (in the add-on's data folder), and your phone's
  cookie only points to it. Signing out cancels it with Trakt and deletes it.
- Caches (artwork details, ratings) live in Kodi's add-on data folder. Nothing is sent anywhere
  except to Trakt or MDBList, TMDB and your own Kodi (and YouTube, when you play a trailer).

## Upcoming

- **"I've watched this"** (being tested): mark a whole show, up to a season or the latest episode, and changes made while Trakt or MDBList is down are sent later.
- **Missed-watch check** (being tested): notices when something finished on Kodi wasn't recorded, and adds it.
- **Black glass look** (0.11.0, being tested): dark or light, artwork behind glass panels, a five-section Home, one-page Now playing, a More page and a poster Calendar.
- **Cast and info while watching** (0.11.0, being tested): who's in what's playing, and what else you've seen them in.
- **One-tap +** (0.11.0, being tested): on every poster, with Undo. Also Coming up and trending on Home, and a full-screen Now playing.
- **Customisable Home** (0.10.0, being tested): move, rename or remove Home's sections, and add any shelf from Discover (your lists, charts, filters) with Edit Home.
- **Play front and centre** (0.9.5, being tested): Play always shows (it asks you to add your Kodi box if there isn't one), a big Play on episode pages, a sticky Play bar on phones and bigger Play buttons in lists.
- **New Home page** (0.8.0, being tested): a big Up next card, Continue watching in one row, Pick for tonight and Start a film.
- **Fewer MDBList requests** (0.9.0 and 0.9.7, being tested): your library stays cached until MDBList says something changed, restarts no longer refetch Discover, and Settings › Status shows what each day's requests were spent on.
- **Fixes being tested:** Pick for tonight and Start a film only show titles that are out (0.9.6); a finished episode no longer starts again (0.9.4, POV now started like its own menus do); Calendar episodes no longer show a day late on MDBList accounts (0.9.2); the episode line and poster in Now playing open the episode page even with the controls open (0.9.3).
- **Fix to retest with 0.9.4:** stopping playback can show Kodi's "Playback failed" message.
- **Tested on a Raspberry Pi 4** (64-bit LibreELEC); so far only CoreELEC has been tried.
- **Newer Node.js** on the box before Node 22's support ends in April 2027.

What's changed in each version is in [CHANGELOG.md](CHANGELOG.md).

## Licence

[MIT](LICENSE).

## Attribution

This product uses the TMDB API but is not endorsed or certified by TMDB. Watchdeck uses Trakt but is not endorsed or certified by Trakt. Ratings, list and watch-tracking data via Trakt or MDBList. Streaming availability data from JustWatch (via TMDB).
