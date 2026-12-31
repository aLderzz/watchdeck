# Changelog

How Watchdeck was built, phase by phase, newest first. This was the README's "Status" section
until the project went public; the README now covers installing and using it.

Unreleased, missed-watch check (31 December 2026):

- **Why:** POV tells Trakt or MDBList only once that you've finished something. If that try fails, the watch is lost, though POV still shows it as watched.
- **What it does:** when something passes 80% on this box's Kodi, Watchdeck checks five minutes later that it was recorded, and adds it with the time you watched it if not. Settings shows the last five results.
- **Off until you turn it on** (Settings › Missed watches, only in the Kodi add-on). It counts everything watched on that box as yours, so it's on for one account at a time.
- **MDBList:** the check finishes when you next open Watchdeck, because your key is only on your phone. It normally takes one request. Trakt checks finish by themselves.
- **Left alone:** specials, rewatches (they already count as watched) and anything whose name in Kodi doesn't match TMDB's. Something watched before its listed air date is checked once that has passed.

Unreleased, "I've watched this" (30 December 2026):

- **I've watched:** a button on every show's page marks the whole show so far, everything up to a season, or just the latest episode, dated today or when each episode aired. Only aired episodes you haven't already watched are sent, so nothing is counted twice, and there's an Undo.
- **Nothing lost in an outage:** if Trakt, MDBList or TMDB can't be reached, or MDBList's daily limit is used up, a change (the +, watched marks, ticks, dropping a show) is saved on the box and sent later with the time you tapped. A line at the top says how many are waiting, with Try now. Before sending, Watchdeck checks what's already recorded.
- **When they're sent:** Trakt changes go out by themselves. MDBList ones go out while the app is open, because your API key is only kept in your phone's cookie. The file (`waiting-edits.json` in the data folder) never holds a key or token.

0.11.0, black glass look and fewer taps, by upthesmokehole (#22) (29 December 2026):

- **New look:** near-black, with each page's own artwork blurred and nearly grey behind see-through panels. Red means play, a date or what's selected, and nothing else. Pictures are slightly dimmed so they're easier on the eyes at night. The typeface is DM Sans (bundled).
- **Light or dark:** More has a Light, Dark or Match phone switch, kept in a cookie on that phone. Dark is the default.
- **Home:** five sections: Up next, Continue watching, Coming up (the next seven days as posters, tap one to see just that day), Your watchlist (what's out, each with a play button) and Trending. Pick for tonight, Start a film and This week are off for new accounts but still in Edit Home. If you've edited Home, it stays as you left it.
- **Now playing:** one page to scroll: picture, controls, cast, summary. The subtitles and audio buttons show what's on. The bar above the tabs has pause and stop; its Stop asks first, as it's right beside Pause. Stop and Next episode in the player act straight away; the Remote's own buttons are unchanged.
- **More is a page:** light or dark, hide spoilers, links to Up Next, Watchlist and Settings, and what you watched lately.
- **Calendar:** the month in posters with the list underneath. Tap a day to see only that day. The agenda and month views are now one page.
- **Posters:** just the picture, the title, one tag at most and the +. The year, score and an actor's part are in the hold-down menu, which now also opens on iPhones; the ⋯ button is gone. A tapped poster grows into its page on browsers that support it.
- **Back button** on film, show, episode, actor and list pages on phones.
- **Remote:** the same layout, in the new colours.
- **Requests:** Home asks Trakt and MDBList for exactly what it did before. The first load asks TMDB for up to a few more pages for the Coming up pictures, kept for a day.

- **Fixes from review:**
  - More, History and pages with a cast no longer stop with an error after a season is marked watched in one go, or when TMDB lists an actor twice (their parts are now shown together).
  - Back goes to the previous page after a refresh, and to Home when there isn't one.
  - A title taken off your watchlist leaves Home and the Watchlist page at once.
  - Coming up leaves out a season you can already play, and Trending keeps its place when Home refreshes.
  - The cast fills in when TMDB comes back, and guest stars that fail to load aren't asked for every 2 seconds.
  - A slow, outdated answer can't replace newer library data.
  - The trailer's YouTube link can be read in light mode.

0.11.0, cast and info while watching (28 December 2026):

- **Cast and info:** Now playing has the series' (or film's) summary and cast, with this episode's guest stars at the end. The summary is never the episode's, so it can't spoil it.
- **Actors:** tap one to see what you've seen them in and what else they're in, with a + for your watchlist.
- **Live only:** the server holds just the title on screen, in memory, and drops it when something else plays, playback stops or nobody has looked for five minutes. The cast isn't part of the 2-second poll. An actor is one TMDB call per tap, guest stars one per episode, and nothing is written to disk.
- **When TMDB is down:** names and roles come from Kodi instead (not yet confirmed on a real Kodi). If Kodi sends no usable TMDB ID, the button is hidden.

0.11.0, one-tap + and full-screen Now playing (28 December 2026):

- **One-tap +:** every poster has a + that adds it to your watchlist. It turns into a tick straight away, with Undo, and goes back to a + if the save fails. Shows you follow have a tick.
- **Now playing:** a slim bar above the tabs opens a full-screen player with the picture, a bar to drag, −30 and +30, and subtitles and audio in a sheet. The phone's Back button closes it. One lost answer from Kodi no longer hides it.
- **Trakt:** edits are sent at most once a second, which is Trakt's limit, so tapping + on several posters works. A full list gets its own message.
- **Testing:** `dev/fake-services.mjs` stands in for Trakt, MDBList and TMDB.

0.10.0, customisable Home (19 December 2026):

- **Edit Home:** a new "Edit Home" button at the bottom of Home (and in Settings) opens the same editor as Discover's shelves. Move Home's sections up or down, rename them, or remove the ones you don't use (Up next, Continue watching, Pick for tonight, Start a film, This week). Removed sections can be added back from the Built-in tab. Reset puts Home back as it was.
- **Shelves from Discover on Home:** add any shelf Discover can have: your own or liked lists, anyone's public list, the streaming charts, Trending, Most watched, Top picks or a filter shelf. Each keeps Discover's options (films or shows, hide watched, how many). They load a moment after the page, like the artwork does.
- **Row lengths:** Continue watching and Start a film can show 6, 12 (as before), 20 or 30 titles.
- **Nothing changes until you edit it:** every account starts with Home exactly as it was. The layout is saved on the box for your account (next to your Discover layout, in `discover-layouts.json`), so it follows you to every phone.
- **No extra MDBList requests for what you remove:** sections you take off Home no longer load at all. A chart shelf shares Discover's daily copy; a list shelf costs what it does on Discover.
- If you remove the Up next card, its show leads the Continue watching row instead.
- **Memory:** details of films and shows you've opened are now cleared from memory about an hour after they expire, so Watchdeck no longer uses more and more memory the longer it runs. Your library is still kept as a fallback for when MDBList or Trakt can't answer. Thanks to upthesmokehole (#20).

0.9.7, MDBList usage and fewer requests (18 December 2026):

- **See where your requests go:** Settings › Status has a new "MDBList usage today" card: what's left of the 1,000 daily requests and when they reset, how many Watchdeck sent and what for (change check, library refresh, Discover charts, lists, ratings, edits), an hour-by-hour strip (tap a bar), and the last week's totals. "Used elsewhere" is MDBList's own count minus Watchdeck's: POV, the MDBList website, or another copy of Watchdeck (such as the dev server) on the same key. The counts are saved in `cache/mdblist-usage.json`, so they survive a restart.
- **Running low line:** Home shows a line when fewer than 200 requests are left (the point where ratings already pause), linking to the usage card.
- **Restarts are free:** Discover's charts, your liked and own lists, list items, watched titles, watched marks, dropped shows and upcoming episodes are now kept on disk like Up Next. Rebooting the Kodi box used to cost about 30 requests; now it costs one change check.
- **Charts once a day, shared:** the trending, most-watched, anticipated and streaming Top 10 charts are fetched once a day instead of twice, and every account on the box shares one copy (per region, which also fixes charts not following a region change).
- **Warm-up only when wanted:** the background Discover warm-up only runs if you've opened Discover in the last 3 days, and only refills shelves that have expired.
- **Date refresh twice a day:** Up Next, upcoming and the calendar refresh when the day changes and once more after 06:00 UTC (so US evening shows that air after midnight still turn up), instead of every 6 hours.
- Ratings stay cached for 7 days: that's the longest MDBList allows.

0.9.6, Pick for tonight fix (18 December 2026):

- **Fix: only titles that are out.** Pick for tonight could suggest a show that hadn't aired yet (e.g. a watchlisted show with no date on the watchlist). It and Start a film now check TMDB's release or first air date and leave out anything not out yet, or with no date at all.

0.9.5, Play front and centre (17 December 2026):

- **Play always shows:** Play buttons used to hide themselves until a Kodi box was added in this browser's Settings (boxes are saved per browser), so on a new phone or the dev server there was no Play anywhere, with no hint why. Now Play always shows; with no box saved, a tap opens a short "Add your Kodi box" sheet that links to Settings. Home's Up next card and Pick for tonight show Play too, and the long-press menu offers it.
- **Not out yet:** episodes that haven't aired and films that aren't out show a greyed-out "Airs Fri 1 Jan" or "Out Tue 26 Jan" button instead of nothing, so it's clear Play will come.
- **Episode pages:** a big Play button now sits in the header, right under the episode's title, with Mark watched beside it.
- **Film and show pages:** Play sits straight under the title; the genres moved below the buttons.
- **Sticky Play on phones:** once the big Play button scrolls off a film, show or episode page, a slim Play bar stays just above the tab bar (and above Now playing).
- **Easier to tap:** the round Play buttons in lists (season lists, Start a film) are filled red and bigger, since phones have no hover to show they're buttons. Continue watching and Up Next have a big Play in the middle of the artwork.

0.9.4, Play starts POV the way POV's own menus do (17 December 2026):

- **Fix, take two:** a finished episode still started again on 0.9.2, and stopping that showed a playlist error. The cause is deeper than 0.8.1 thought: Watchdeck started POV by queueing its link in Kodi's video queue, Kodi then waits for POV to hand that queued item a stream, and POV never does (it plays the stream itself). So Kodi kept the item waiting all episode, went back to it at the end, and called it failed when POV finished.
- **Now:** on a box with the Watchdeck add-on (0.9.4 or later), Watchdeck asks the add-on to start POV with Kodi's RunPlugin, exactly as POV's own menus do, so nothing is queued and nothing waits. This may also fix the "Playback failed" message after Stop.
- Boxes without the add-on still use the queue, and the queue clean-up from 0.8.1 now also starts when Kodi is slow to answer.

0.9.3, Now playing links (17 December 2026):

- **Fix:** tapping the episode line in the Now playing bar while its controls were open seemed to do nothing, because the episode page opened underneath the open panel. The panel now closes whenever you go to another page.
- **Bigger target:** the poster in the Now playing bar now opens the episode's page too (or the film's page for a film).

0.9.2, re-release of 0.9.1 (17 December 2026):

- No changes. 0.9.1's release went out, but GitHub Pages failed to publish the Kodi repository listing, so boxes couldn't see it.

0.9.1, calendar days for MDBList accounts (17 December 2026):

- **Fix:** on MDBList accounts, US shows that air in the evening (Boston Blue, Sheriff Country and others) showed on the Calendar and in This week a day late. MDBList dates episodes by their air time in UK time, so 9 pm on a Friday in New York became Saturday. 0.4.0 fixed this for Trakt accounts only. Episodes now use TMDB's air date, which is the day they air where the show is made, matching Trakt accounts. This costs no extra MDBList requests.

0.9.0, fewer MDBList requests (17 December 2026):

- **Cached until something changes:** your library used to be fetched again every 15 minutes whether or not anything had changed. Now it stays cached and, at most every 5 minutes while you use the app, Watchdeck asks MDBList (or Trakt) one cheap question: what changed since last time? Only the parts that changed are fetched again: a new watch refreshes Up Next and history, a watchlist change refreshes the watchlist, and so on. Opening the app costs about 1 request instead of about 10. Changes made outside Watchdeck (POV marking an episode watched, an edit on the MDBList site) still show within 5 minutes.
- **Date-based parts refresh on their own:** This week, the calendar and "new episode" badges change with the date, not with anything you do, so they refresh every 6 hours and when the day changes.
- **Pull down to refresh** reloads the page and checks for changes straight away. It never refetches everything: that stays in Settings › Resync, so it can't happen by accident.
- **When MDBList says no:** if a refresh is refused (e.g. the daily limit is used up), Watchdeck keeps showing the last good copy, with an "Out of date" line saying when it's from and why. The copies on disk serve this for up to a week, even after a restart.
- **No wasted requests at the limit:** once MDBList says the daily limit is used up, Watchdeck stops asking until it resets at midnight UTC.

0.8.1, no replay after an episode ends (17 December 2026):

- **Fix:** when a film or episode started from Watchdeck finished, Kodi started it again, and stopping that showed a playlist error in the corner. Watchdeck starts POV from Kodi's video queue (for subtitles), but POV plays its stream on its own and leaves Watchdeck's item in the queue, so Kodi went back to it at the end. Watchdeck now empties the queue once POV's video is playing.

0.8.0, new Home page (17 December 2026):

- **Up next card:** the top of Home is one big card for the show most likely next for you tonight: something new since you caught up, or else the show you watched last. It shows the episode's still (or the show's backdrop when Hide spoilers is on), the episode, when it aired, your progress and a large Play button.
- **Continue watching is one row:** the rest of the shows you're watching sit in a sideways row of wide cards with the show's backdrop, a round Play button and a progress bar, so a phone shows several at once instead of three tall cards. "New for you" is merged in: those shows come first, with their green "New episode" or "New season" tag. "All" shows how many there are.
- **Pick for tonight:** a title from your watchlist that fits what you watch (the same taste Discover uses), with why it was picked, where it streams and a Play button. Shuffle shows another.
- **Start a film:** films from your watchlist that are out and not yet watched, newest added first, each with Play and the service it streams on.
- **This week includes today:** Today is the first, highlighted card of the week strip, replacing the separate "Out today" row.
- **Slimmer header:** the date and a small "This week: 6 episodes, 1 film" count on one line, in place of the big greeting.
- "Recently added to your watchlist" is gone from Home; Start a film and Pick for tonight cover the watchlist now.
- Artwork, the pick, films and the week's count load a moment after the page, so Home shows up as fast as before.

0.7.1, episodes when MDBList is out (17 December 2026):

- **Episodes always show:** a show's season list comes from TMDB, so it now stays when MDBList can't answer (e.g. the daily request limit is used up). Before, the whole list was replaced by "Episodes unavailable".
- **Ticks pause instead:** while your watched episodes can't be loaded, a note above the seasons says why and the watched ticks, season buttons and Next up card are hidden, so nothing looks unwatched by mistake and no save fails halfway. Episode pages show the note in place of Mark watched. Everything comes back once MDBList answers again.

0.7.0, episode pages (17 December 2026):

- **Episode pages:** tap an episode anywhere to open its page: the still across the top, its code, title, air date, runtime and TMDB rating, the synopsis, who directed and wrote it, and its guest stars (each opens their person page). Play, Mark watched and previous/next (across seasons) are on the page, and once it's watched an "Up next" card shows the next episode you haven't seen.
- **Richer season list:** each episode row has a small still with the episode number, its date, runtime and rating, and a line of synopsis. Tap it for the episode page.
- **Just this one or up to here:** ticking an episode with unwatched ones before it now asks with two full-size buttons, "Just this one" or "Up to here (N)", in the season list and on episode pages. This replaces the small "Watched up to here" link and the pop-up.
- **Next up on show pages:** once you've started a show, a card under the header shows your next episode with its still and synopsis, and a Mark watched button that moves the card on to the following episode (and ticks it in the season list too).
- **Links to episodes:** the episode line in the Now playing bar, Up Next and Home's Continue watching opens that episode's page, e.g. to look up a guest star mid-episode.
- **Hide spoilers (Settings, off by default):** blurs the stills and synopses of episodes you haven't watched. On an episode page, tap to show them. Episode names stay visible. Saved per device.

0.6.0, customisable Discover (17 December 2026):

- **Edit shelves:** a button at the bottom of Discover (and in Settings) opens a list of your shelves. Move them up or down, rename them, remove them, or add more. A Done button stays above the tab bar and takes you back to Discover. Each shelf can show films, shows or both, hide titles you've watched or have on your watchlist, and show up to 10, 20, 30 or 50 titles. Changes save straight away.
- **Shelves you can add:** Top picks, the streaming charts (with a button per service, or one service on its own), Trending, Most watched, Most anticipated, and any of your own lists or lists you've liked. Up to 20 shelves.
- **Saved on the box, per account:** your layout is kept in the add-on's data folder (`data/discover-layouts.json`), so it follows you to every phone you sign in on. New accounts start with the same shelves as before, and "Reset to default shelves" brings them back.
- The "Hide watched" and "Hide watchlisted" buttons at the top of Discover are now options on each shelf.
- **Find lists:** a third tab when adding a shelf. Before you type it shows Trakt's trending and popular lists, or MDBList's top lists; type to search, or paste a trakt.tv or mdblist.com list link. Adding a list as a shelf doesn't like it or save it to your account.
  - Every account can use Trakt's public lists. MDBList accounts read them with the built-in Trakt app's ID, with no Trakt sign-in.
  - MDBList's public lists are for MDBList accounts only, because MDBList always needs an API key.
- **Filter shelves:** a Filters tab builds a shelf from any mix of genre, decade and streaming service, films, shows or both, ordered by popular, top rated or newest (e.g. "Top rated Crime films from the 1990s on Netflix"). Titles come from TMDB, so these shelves cost no MDBList or Trakt requests. TMDB has no Horror, Thriller, Romance or History genre for TV, so those shelves show films only.

0.5.0 (17 December 2026; not released on its own, included in 0.6.0):

- **Add to home screen guide:** a card on Home explains how to add Watchdeck to your phone's home screen (Chrome: ⋮ › Add to Home screen; iPhone: Share › Add to Home Screen), with your phone's steps first. Watchdeck runs over plain HTTP, where browsers don't offer a one-tap Install button. The card hides when Watchdeck is opened from the shortcut, and × or "Done" hides it for good. The iPhone shortcut opens full screen and is named Watchdeck.
- **Loading feedback:** when a page takes more than 4 seconds, a "Still loading" note with a spinner appears above the grey outlines, saying the first load after signing in can take a minute. Signing in with Trakt shows a spinner while your library loads.
- **Trakt's 1 February 2027 change checked:** Trakt will only accept sign-ins on auth.trakt.tv. Watchdeck's sign-in, token refresh and sign-out already use it, so nothing changes.
- The home screen description now mentions Trakt as well as MDBList.

0.4.1 (17 December 2026):

- **Fix: Sign in with Trakt on the Kodi box.** 0.4.0 was built without the built-in Trakt app's client ID, so the box asked for your own Trakt app. The release now also picks the ID up from a repository secret.
- 0.4.0's update didn't reach boxes (GitHub Pages failed to publish), so this release carries it.

0.4.0, Trakt integration (17 December 2026):

- **Sign in with Trakt:** the Welcome page shows a code to enter at Trakt's activate page on any phone or computer, and signs you in once you approve. Each account uses Trakt or MDBList, never both, and nothing syncs between them.
- **Your own Trakt app (optional):** paste its client ID under "Use your own Trakt app". Otherwise the app built into the release is used (`TRAKT_CLIENT_ID`, a repository variable, written into the zip's `defaults.json`).
- **Sign-ins kept on the box:** Trakt's tokens are saved encrypted in the add-on's data folder (`data/trakt-signins.json`), not in cookies, because each refresh replaces the old token. They renew themselves before their 7 days run out. Sign out cancels the sign-in with Trakt and deletes it.
- **Everything works with Trakt:**
  - Home, Up Next, Watchlist, History, lists you've liked, the Calendar (episodes, premieres, streaming releases of films) and title pages (plays, episode ticks, dropped shows).
  - Every edit: watchlist, mark watched or unwatched, episode ticks, drop show, like list.
  - The rating shown is Trakt's own. Posters still come from TMDB.
- **Discover with Trakt:** trending, most watched this week and most anticipated come from Trakt. Trakt has no streaming Top 10s, so Trakt accounts get **"Popular on Netflix"** (and the other services) from TMDB instead.
- **Calendar days:** Trakt gives air times in UTC, so episodes are dated by the day they air where the show is made (a US show at 9 pm on Friday stays on Friday), matching MDBList.
- **First sign-in:** the Welcome page says the first library load can take a minute while posters are fetched.
- **Under the hood:** MDBList now sits behind a tracking-provider interface (`src/lib/server/providers/`), with Trakt as the second provider.

0.3.2 (17 December 2026):

- No changes to the app: a release to check that boxes update by themselves from the Watchdeck repository.

0.3.1 (17 December 2026):

- **Fix: "Could not connect to repository"** after adding the github.io source in Kodi's file manager. Kodi remembers which files a source listed and then refuses other files in that folder, including `addons.xml.sha256`; the site's page now lists `addons.xml` and its checksum too.

0.3.0, the first public release (17 December 2026):

- **One way to start POV:** the "Alternative" start method (`Addons.ExecuteAddon`) is gone from Settings, because POV restarted playback about 27 s after Stop with it. Play always uses Kodi's video queue, which keeps subtitles working.
- **MIT licence** (`LICENSE`, also inside the add-on zip as `LICENSE.txt`).
- **README** rewritten for people installing the add-on; this changelog holds the phase history.
- **API key only:** "Sign in with MDBList" (OAuth) is gone: the button, `/auth/*`, token renewal, `MDBLIST_CLIENT_ID`/`MDBLIST_CLIENT_SECRET` and the add-on's "MDBList sign-in" settings. Everyone pastes their own MDBList API key; anyone signed in the old way is asked for their key once.
- **Automatic updates:** a Kodi repository add-on, `repository.watchdeck`. Each release also publishes `addons.xml` and artwork to GitHub Pages, and the zips (with `.sha256` files) stay on GitHub Releases; `<path>` in `addons.xml` points Kodi at them. Install the repository once and Kodi updates Watchdeck by itself. `npm run kodi:repo` builds it (`scripts/build-kodi-repo.mjs`).

New logo and Kodi screenshots (after Phase 13, v0.2.1):

- **New logo:** a fanned deck of three cards with a W on each, the front one red. Used for the browser tab, the home screen icon and the Kodi add-on icon and background.
- **Screenshots in Kodi:** the add-on's info page shows four phone screenshots (Home, Discover, Remote, Calendar), in `kodi-addon/resources/media/`.

Kodi add-on (Phase 13):

- **Watchdeck runs on the Kodi box itself** as a service add-on, `service.watchdeck`. Kodi starts it at boot and stops it on shutdown. On the phone (home Wi-Fi), open `http://<box name>.local`, e.g. `http://coreelec.local`, or the box's IP. A name set up on your router works too. Rename the box in CoreELEC/LibreELEC's network settings for a nicer name.
- **Any local name works:** the add-on starts the server with `start.mjs`, which trusts the name the phone used (IP addresses, one-word names, `.local`, `.lan`, `.home`, `.internal`, `.home.arpa`) and refuses others. The "Address override" setting pins one address instead.
- **Port 80** by default, so the address needs no `:number`; if something else uses 80, the add-on moves to 8095 and shows a notice.
- **Home screen:** a web app manifest and icon (`static/`) give Chrome's "Add to Home screen" a proper Watchdeck icon and name.
- **Discover warms up by itself:** a few seconds after you open any page, its shelves load into the cache in the background (`lib/server/warm.ts`), at most every 30 minutes per person.
- **Install:** download `service.watchdeck-<version>.zip` from the repo's [Releases](https://github.com/aLderzz/watchdeck/releases), copy it to the box and use Kodi's **Add-ons › Install from zip file**. Settings and sign-ins are kept across updates.
- **Releasing a new version:** bump `version` in `package.json`, merge, then push a matching tag (`git tag v0.2.0` then `git push origin v0.2.0`). The **Kodi add-on release** workflow builds the zip with the `TMDB_READ_TOKEN` repository secret built in and publishes the release. Kodi refuses a changed zip with the same version, so every zip needs a new version. To build locally instead: `npm run build`, then `npm run kodi:zip` (takes the token from `.env`).
- **In Kodi:** the add-on has an icon and background, and its settings have **Show the address to open** and **View log** buttons.
- **Settings** (in Kodi: Add-ons › My add-ons › Services › Watchdeck › Configure): your own TMDB token (optional: `npm run kodi:zip` builds in the `TMDB_READ_TOKEN` from `.env`, never committed), port (8095), address override, optional MDBList client ID and secret. Saving restarts the server.
- **Supported boxes:** 32-bit ARM (CoreELEC Amlogic-ng) and 64-bit ARM (LibreELEC 12 on Raspberry Pi 4; untested on a real Pi). The zip carries Node 22 for both and picks one at start. Node 22 is the last Node with a 32-bit ARM build, supported until April 2027.
- **Data:** caches, the server's log (`watchdeck.log`) and the cookie key live in Kodi's add-on data folder (`/storage/.kodi/userdata/addon_data/service.watchdeck/`), so they survive updates.
- **This box is already set up** in Watchdeck's Settings: the add-on reads Kodi's own web server port and login (Kodi needs Settings › Services › Control › Allow remote control via HTTP turned on). Other boxes can still be added by hand.
- Code changes: `CACHE_DIR` picks the cache folder (default `./cache`); over plain `http://` (other than localhost) cookies are no longer marked Secure, so sign-in works on the LAN.

Pull to reload (after Phase 12):

- **Pull down reloads the app** (fresh page and fresh app code), without spending MDBList requests: the library still comes from the 15-minute cache.
- **New versions load by themselves** in a production build: the app checks every 5 minutes (and when you come back to the tab), and the next link you tap after a deploy loads the whole page. On the dev server, pull down instead.
- **Resync with MDBList** is now a button in **Settings › Library**, for the rare times something changed outside Watchdeck. The Refresh links in page headers are gone.

Show progress (after Phase 12):

- **Started shows are told apart:** posters and show pages say **✓ Watched** (finished), **In progress**, **Caught up** (every aired episode watched, more to come), **New episode** or **New season**. A show whose next episode hasn't aired yet stays out of Continue watching and Up Next. "New" means you were caught up and the next episode aired after you last watched, within the last 3 weeks. Discover's "Hide watched" hides every show you've started.
- **Home: New for you** lists those new episodes and seasons (with Play), above Continue watching.
- **Calendar:** a **Premieres** chip, and premieres of shows you're caught up on get a green edge and "You're caught up".
- **Now playing:** subtitles list and switching now work (POV is started from Kodi's video queue), subtitle **timing** (±0.1 s / ±0.5 s), and Subtitles/Audio are collapsible rows.

Phase 12 (UI cleanup) done:

- **Posters:** the ＋ button is gone (the ⋯ menu handles the watchlist); a small **Watchlist** tag shows instead. Suggestions and filmographies skip titles with no artwork (unless you've watched them).
- **History** shows the show's poster for episodes (looked up on TMDB, cached for two weeks).
- **Phones:** page descriptions are hidden; the top bar slides away while scrolling down and returns on scroll up.
- **Film and show pages:** poster beside the title, full-width Play button, and equal tiles for Trailer, Watchlist, Mark watched / Watched again, Other date and Drop show. Ratings sit in one swipeable row of equal tiles. Where to watch lists streaming services only (no rent or buy).
- **Filters** are tap-to-toggle chips (Discover, Calendar, person pages). Calendar controls fit on two lines; phones always get the agenda (the month grid is for wider screens).

Phase 11 (phone polish) done:

- **Home is a "tonight" dashboard:** Continue watching (next 3 Up Next episodes, one-tap Play on Kodi), Out today, This week and recent watchlist adds. The tab bar now starts with **Home**; Up Next moved under **More**.
- **Quick menu on any poster:** long-press (or right-click, or the ⋯ button) for Play on Kodi (films; shows play the next unwatched episode via POV's smart play), Watch trailer, add/remove watchlist, Mark watched and Details.
- **Snappier:** placeholder outlines while a slow page loads, a thin top loading bar, **pull down to refresh** your library, and the library is kept on disk (`cache/library.json`, gitignored, up to 24 h) so pages load instantly after a server restart and refresh in the background.

Phase 10 (phone-first) done:

- **Bottom tab bar on phones:** Up Next · Discover · Search · Calendar · Remote, with Watchlist, History and Settings under **More**. The Now playing bar sits just above it. Desktop keeps the header links. Search on phones has its own box on the Search page.
- **Kodi remote** (`/remote`, also from the Now playing panel): Home, Info, Menu, Player (on-screen controls), a D-pad with OK (arrows repeat while held, short vibration on Android), Back, Play/Pause, Stop (asks first), −10 s / +30 s, and a box that types into Kodi's on-screen keyboard.
- **Trailers play inside Watchdeck** (YouTube's no-cookie embed) full screen, landscape on phones, with an "Open in YouTube" fallback.
- Installing as an app (PWA) is planned for later; it needs HTTPS.

Phase 9 (Now playing) done:

- **Now playing bar** at the bottom of every page while Kodi plays something: artwork, title and episode, progress, **pause/resume** and **stop** (asks first). Appears as "Finding a source…" straight after pressing Play.
- **Expand** for a scrub bar, −10 s / +30 s, **subtitles** (Off, each track, "Search on TV…" opens Kodi's subtitle download), **audio tracks**, and **Next episode** (asks first; plays it through POV). With several Kodi boxes, a switcher picks which one the bar follows (the last one you pressed Play on, else the default).
- **Updates** by polling: every 2 s while playing, every 15 s when idle, paused while the tab is hidden; the clock ticks along locally in between.

Phase 8 (Play on Kodi) done:

- **Play buttons** start films and episodes in the **POV** add-on on a Kodi box, which then scrapes your debrid service as usual: on film pages, "Play next: SxxExx" on show pages, a play button per aired episode in Seasons, and on every Up Next card.
- **Settings › Kodi:** add up to 5 Kodi boxes (address, port, login) with **Test** (checks Kodi and that POV is installed), a default box, and a ▾ picker on the main button when there are several. Logins are encrypted in a cookie on that browser and cleared on sign out.
- **Options:** use POV's own autoplay setting, always play the best source, or always show POV's source list; and a standard (`Player.Open`) or alternative (`Addons.ExecuteAddon`) way to start POV.
- **Kodi setup:** Settings › Services › Control › "Allow remote control via HTTP", with a username and password (port 8080 by default). Watchdeck must run on the same network as Kodi.
- POV play URL: `plugin://plugin.video.pov/?mode=play_media&mediatype=movie|episode&tmdb_id=…[&season=…&episode=…][&autoplay=true|false]`.

Phase 7 (bring your own MDBList) done:

- **Sign in** on `/welcome`: **Sign in with MDBList** (OAuth, once the app is registered — see Configuration) or **paste an API key**. Signed-out visitors only see the welcome page.
- **No keys on the server:** each person's MDBList access is encrypted (AES-256-GCM with `SESSION_SECRET`) into their own httpOnly cookie. OAuth tokens renew themselves in the last 7 of their 30 days. Changing `SESSION_SECRET` signs everyone out.
- **Separate data per person:** library, Discover and rate-limit caches are kept per MDBList account; TMDB details and the ratings cache are shared.
- **Settings:** account, **Sign out**, and **streaming region** (guessed from the browser language, default GB) for where-to-watch, age ratings and Top 10 charts.
- TMDB still uses the app's own token. Hosting it publicly (Docker, HTTPS, domain) is Phase 8.

Phase 6 (editing) done:

- **Watchlist:** a ＋ / ✓ button on every poster and on film and show pages.
- **Films:** "Mark watched" (now, or another date / release day), "Watched again", and a list of your plays with Remove.
- **Shows:** a Seasons section with a ✓ per episode, "✓ Season", "Watched up to here", and per-season progress. **Drop show / Resume show** takes it out of (or back into) Up Next.
- **Up Next:** a one-tap ✓ for the next episode on each card.
- **Liked lists:** Like / Unlike on list pages.
- Buttons update straight away and save in the background; if MDBList refuses, they flip back and a message explains why.
- Edits go through `POST /api/edit` on this server (JSON only, so other websites can't trigger it), which holds the API key. Each edit is 1–3 MDBList requests; only the affected cached data is refreshed.
- MDBList applies the watched state at once but adds plays to history, Up Next and the history page 15–40 seconds later. So Up Next cards show "next one shortly" rather than reloading, the cached copies are refreshed again after 45 s and 2 min, and undoing a watch keeps removing its late-arriving play for a few minutes.
- Episode ticks read MDBList's per-episode watched state (immediate), one request per 100 aired episodes, cached 15 minutes.

Phase 5 (person pages):

- `/person/[tmdbId]`: photo, bio, age and birthplace, "You've seen 12 of 34" progress, **Known for** and **Best you haven't seen** shelves, and a filmography grid with watched/watchlist marks, upcoming-release banners, Films/Shows and Acting/Directing/Writing tabs, sorting and "Hide watched".
- Reached from cast photos and the new "Directed by" / "Created by" line on film and show pages, and from a **People** row in search results.
- Talk shows, news, reality and documentary appearances, cameos as themselves, one-episode credits and producing are left out.
- All TMDB (cached a day); watched marks reuse cached library data, so person pages cost no MDBList requests.

Phase 4 (Discover):

- `/discover` (replaces the old Lists page; `/lists` redirects here): a rotating hero banner of top picks, then:
  - **Top picks for you**: TMDB recommendations for your 40 most recent watches (a title suggested by several of them ranks highest), boosted by how many of your liked lists it's in, your favourite genres and its rating. Each card says why ("Because you watched X & Y").
  - **Top 10**: one shelf with buttons for Netflix, Prime Video, Disney+, Apple TV+, NOW and Paramount+ (UK, from JustWatch via MDBList) and a films/shows toggle.
  - **Trending** and **Most watched** (this week): MDBList's official lists (from Trakt), each with a films/shows toggle. Toggles and the Top 10 service are remembered.
  - **Most anticipated for you**: unreleased films and new shows (never new seasons; the calendar covers those), from MDBList's anticipated list and TMDB's upcoming titles for the next year. Nothing unreleased has reviews yet, so they're ranked by hype, your genres, whether your recent watches recommend them, and the track record of the director/creator and of earlier films in the series. Each card says why, e.g. "Taylor Sheridan's work averages 8.0".
  - "Hide watched" is on by default (and remembered); "Hide watchlisted" is optional.
- Your taste is learned from your 150 most recent films and 100 most recent shows: one TMDB request per title, kept for 14 days in `cache/tmdb-facts.json` (people in `cache/tmdb-people.json`). TMDB has no daily cap; a first-ever load takes a few seconds, later ones about a second.
- A full Discover refresh costs about 28 MDBList requests; everything is cached for 6–12 hours, so reloads are free. MDBList calls are limited to 4 at a time, with one retry on a 502/503, and failures are cached for 2 minutes so reloads don't re-spend requests.

Phase 3 (your MDBList library, read-only):

- `/` (home): Up Next, a "This week" strip of upcoming episodes and releases, and recent watchlist additions.
- `/calendar`: new episodes, premieres and digital film releases for your watchlist and the shows you watch (as set in MDBList's Preferences > Calendar). Agenda list on phones, month grid on wider screens (toggle to override); filters for episodes/films and watchlist only. Same-day binge drops are grouped ("S03E01–E08"). One MDBList request per month viewed.
- `/up-next`: shows you're partway through, with the next episode, progress and UK streaming services.
- `/watchlist`: poster grid with MDBList scores, Movies/Shows tabs and sorting. Posters of titles with a new episode, premiere or release in the next 30 days (or a film out in the last week) carry a blue date banner.
- `/history`: your 100 most recent films and episodes, grouped by day.
- `/lists/[id]`: a list by another MDBList user that you've liked.
- "Watched" and "On your watchlist" marks on detail pages, search results and list grids.

Library data is cached in memory for 15 minutes; **Settings › Resync with MDBList** fetches fresh data now. A watchlist or list (up to 1,000 titles, with every rating) costs one MDBList request, and its ratings are copied into the ratings cache so those detail pages cost nothing.

Earlier phases:

- `/search?q=…&type=all|movie|show`: poster grid. Search runs on TMDB, so it doesn't use MDBList's daily quota.
- `/movie/[tmdbId]` and `/show/[tmdbId]`: backdrop, poster, facts, trailer, UK streaming providers, cast and recommendations from TMDB, plus ratings from every source (IMDb, Rotten Tomatoes, Metacritic, Letterboxd, Trakt…) via MDBList.
- `/status`: checks both API connections and shows MDBList requests left today.

MDBList's free tier allows 1,000 requests a day, so its use for ratings is limited:

- Ratings are fetched only on detail pages (never search results): one request per title.
- They're cached for 7 days (MDBList's limit for personal use) in `cache/mdblist-ratings.json`, which survives restarts. Delete the `cache/` folder to clear it.
- Once fewer than 200 requests are left for the day (`RATINGS_RESERVE` in `src/lib/server/mdblist.ts`), ratings pause and the page shows TMDB's own rating instead, keeping the rest for watch tracking and lists.

## Original plan

**Architecture**

```
Browser ──► SvelteKit server ──► MDBList API (watch tracking, lists, ratings)
            (holds API keys,  └─► TMDB API    (search, details, artwork, trailers)
             caches responses)
```

API keys stay server-side only; the browser never sees them. Responses are cached to stay within MDBList's daily request limits.

**Stack**

- SvelteKit + TypeScript (UI and server code in one project)
- Tailwind CSS
- Cache: in-memory first, SQLite later if needed
- Installable as a PWA

**Phases (the original plan)**

1. Connect: verify the API keys and show account/limits
2. Search and detail pages: posters, backdrop, ratings from every source
3. My lists and watchlist (read-only), calendar
4. Discover: storefront of new and recommended titles, streaming charts
5. Person pages: filmographies with your watched progress
6. Editing: watchlist, mark watched, episode ticks, drop shows, like lists
7. Bring your own MDBList: sign in with MDBList or an API key, per-user data and region
8. Play on Kodi: start films and episodes in POV from Watchdeck
9. Now playing: bar with pause, stop, seek, subtitles, audio, next episode
10. Phone-first: bottom tab bar, Kodi remote, in-app trailers
11. Phone polish: tonight home, quick menu on posters, loading outlines, pull to refresh, kept cache
12. UI cleanup: tidier posters, title pages, filters and headers on phones
13. Kodi add-on: run Watchdeck on the Kodi box itself, installed like any add-on
14. Later: install as an app (PWA), which needs HTTPS
