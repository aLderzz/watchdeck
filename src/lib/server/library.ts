/**
 * The signed-in person's library: watchlist, Up Next, upcoming episodes,
 * history and liked lists.
 *
 * The data comes from their tracking provider (MDBList today; see
 * providers/). This file adds the caching and the logic every provider
 * shares. Most calls are one provider request, cached in memory for a day
 * (0.9.0: the change check in freshness.ts refetches what changed sooner);
 * the busiest are also kept on disk so they serve straight after a restart
 * (cachedKept).
 */
import {
	daysFromToday,
	freshness,
	hasAired,
	RECENT_DAYS,
	SOON_DAYS,
	type ComingUp,
	type HistoryEntry,
	type LibraryItem,
	type LikedList,
	type ShowState,
	type UpNextItem
} from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import type { WatchlistMarks } from '#lib/watchlist.svelte.ts';
import { cached, cachedKept, DAY, invalidate, keptAs, MINUTE } from './cache';
import { provider, type Play, type WatchedIds } from './providers';
import { userPrefix } from './session';
import { getPosterPath } from './tmdb';
import { waitingWatchlist, withoutWaitingEpisodes, withWaitingFilms } from './waiting';

export type { Play, WatchedTitle } from './providers';

/**
 * How long library data is cached. Long, because the change check
 * (freshness.ts, 0.9.0) refetches a part as soon as the tracker says it
 * changed; before 0.9.0 this was 15 minutes, which spent requests on data
 * that hadn't changed.
 */
export const LIBRARY_TTL = DAY;
/** Cache-key prefix for the signed-in person's library (kept apart per account). */
export const prefix = () => `${userPrefix()}library:`;

/** Forget cached library data so the next load fetches fresh (Settings › Resync). */
export function refreshLibrary(): void {
	invalidate(prefix());
}

/** Discover's taste profile: rebuilt a few times a day (it's mostly TMDB work). */
export const LIST_TTL = 6 * 60 * MINUTE;

// ---------------------------------------------------------------------------
// Upcoming episodes (for "airing soon")
// ---------------------------------------------------------------------------

/** Next future episode for every followed or watchlisted show, keyed by TMDB id. */
export function getUpcomingEpisodes() {
	// Kept on disk as entries (a Map isn't plain JSON), so a restart costs nothing (0.9.7).
	return keptAs(
		`${prefix()}upcoming:v2`,
		LIBRARY_TTL,
		() => provider().upcomingEpisodes(),
		(map) => [...map],
		(entries) => new Map(entries)
	);
}

/**
 * What's coming up for a title, if within the highlight window:
 * a show's next episode (or its premiere date), or a film's release
 * (including ones released in the last few days).
 */
function comingUpFor(item: LibraryItem, episodes: Map<number, ComingUp>): ComingUp | null {
	let next: ComingUp | null = null;
	if (item.type === 'show') {
		next =
			episodes.get(item.tmdbId) ??
			(item.releaseDate ? { date: item.releaseDate, label: 'Series premiere' } : null);
	} else if (item.releaseDate) {
		next = { date: item.releaseDate, label: 'Film release' };
	}
	if (!next) return null;

	const days = daysFromToday(next.date);
	const earliest = item.type === 'movie' ? -RECENT_DAYS : 0;
	return days >= earliest && days <= SOON_DAYS ? next : null;
}

// ---------------------------------------------------------------------------
// Watchlist and lists
// ---------------------------------------------------------------------------

/** The whole watchlist, with ratings and posters. */
export async function getWatchlist() {
	const [items, waiting] = await Promise.all([
		cachedKept(`${prefix()}watchlist`, LIBRARY_TTL, () => provider().watchlist()),
		waitingWatchlist()
	]);
	// Taken off while the tracker couldn't be reached: gone here already.
	const leaving = waiting.filter((w) => !w.on);
	if (!leaving.length) return items;
	return items.filter((i) => !leaving.some((w) => w.type === i.type && w.id === i.tmdbId));
}

/** Watchlist with "coming up" filled in. Episodes are optional: if that call fails we still return the list. */
export async function getWatchlistWithUpcoming(): Promise<LibraryItem[]> {
	const [items, episodes] = await Promise.all([
		getWatchlist(),
		getUpcomingEpisodes().catch(() => new Map<number, ComingUp>())
	]);
	return items.map((item) => ({ ...item, comingUp: comingUpFor(item, episodes) }));
}

/** Lists by other users that you've liked, most recently liked first. */
export function getLikedLists() {
	return cachedKept(`${prefix()}liked`, LIBRARY_TTL, () => provider().likedLists());
}

/** Your own lists (customisable Discover, 0.6.0). */
export function getOwnLists() {
	return cachedKept(`${prefix()}own-lists`, LIBRARY_TTL, () => provider().ownLists());
}

/** A list's details: from the liked-lists cache when possible, else one request. */
export async function getListInfo(id: number): Promise<LikedList> {
	const liked = await getLikedLists().catch(() => [] as LikedList[]);
	const found = liked.find((l) => l.id === id);
	if (found) return found;
	return cachedKept(`${prefix()}list-info:${id}`, LIBRARY_TTL, () => provider().listInfo(id));
}

/** All items of a list (up to 1,000). */
export function getListItems(id: number) {
	return cachedKept(`${prefix()}list:${id}`, LIBRARY_TTL, () => provider().listItems(id));
}

// ---------------------------------------------------------------------------
// Up Next
// ---------------------------------------------------------------------------

/** Shows you're partway through, with the next episode and streaming services. */
export async function getUpNext(): Promise<UpNextItem[]> {
	return withoutWaitingEpisodes(await trackerUpNext());
}

function trackerUpNext() {
	return cachedKept(`${prefix()}upnext:v2`, LIBRARY_TTL, (): Promise<UpNextItem[]> =>
		provider().upNext()
	);
}

// ---------------------------------------------------------------------------
// History and "watched" marks
// ---------------------------------------------------------------------------

/** Recently watched films and episodes, newest first (at most 100). */
export function getHistory() {
	return cachedKept(`${prefix()}history`, LIBRARY_TTL, async (): Promise<HistoryEntry[]> => {
		const entries = await provider().history();
		const recent = entries
			.sort((a, b) => Date.parse(b.watchedAt) - Date.parse(a.watchedAt))
			.slice(0, 100);
		// Fill in missing show posters from TMDB (cached for weeks).
		const showIds = [
			...new Set(recent.filter((e) => e.type === 'show' && !e.posterPath).map((e) => e.tmdbId))
		];
		const posters = new Map(
			await Promise.all(
				showIds.map(async (id) => [id, await getPosterPath('show', id).catch(() => null)] as const)
			)
		);
		return recent.map((e) =>
			e.type === 'show' && !e.posterPath ? { ...e, posterPath: posters.get(e.tmdbId) ?? null } : e
		);
	});
}

/**
 * For every show you've started that hasn't ended: "progress" when aired episodes
 * are left to watch, "new-season" / "new-episode" when you were caught up and
 * something new aired in the last few weeks (Phase 12), or "caught-up" when you've
 * watched everything that has aired so far. Ended shows aren't listed; they're
 * simply "watched".
 *
 * The provider's "in progress" flag (MDBList's `completed`) stays false until a show ends, so on its own it can't
 * tell "behind" from "waiting for the next season". Up Next's next episode can:
 * if it hasn't aired yet (or the show isn't in Up Next), you're caught up.
 */
export async function getShowStates(): Promise<Record<number, ShowState>> {
	const [ids, upNext, dropped] = await Promise.all([
		getWatchedIds(),
		// The tracker's own: a show missing from this one counts as caught up.
		trackerUpNext(),
		getDroppedIds().catch(() => new Set<number>())
	]);
	const now = Date.now();
	const next = new Map(upNext.map((u) => [u.tmdbId, u]));
	const states: Record<number, ShowState> = {};
	for (const id of ids.showsInProgress) {
		const item = next.get(id);
		if (item && hasAired(item, now)) states[id] = freshness(item, now) ?? 'progress';
		// Dropped shows leave Up Next, so their absence says nothing about being caught up.
		else if (dropped.has(id)) states[id] = 'progress';
		else states[id] = 'caught-up';
	}
	return states;
}

/** TMDB ids you've watched (films) or started (shows), for "Watched" marks. */
export async function getWatchedIds(): Promise<WatchedIds> {
	const ids = await keptAs(
		`${prefix()}watched-ids:v2`,
		LIBRARY_TTL,
		() => provider().watchedIds(),
		(ids) => ({
			movies: [...ids.movies],
			shows: [...ids.shows],
			showsInProgress: [...ids.showsInProgress]
		}),
		(json) => ({
			movies: new Set(json.movies),
			shows: new Set(json.shows),
			showsInProgress: new Set(json.showsInProgress)
		})
	);
	const movies = await withWaitingFilms(ids.movies);
	return movies === ids.movies ? ids : { ...ids, movies };
}

/**
 * What's on your watchlist and which shows you follow, for the + on every
 * poster (one-tap +). All three lists are cached, so this costs no requests.
 */
export async function getWatchlistMarks(): Promise<WatchlistMarks> {
	// Before reading: an edit saved after this may not be in the answer.
	const at = Date.now();
	const [watchlist, watched, dropped, waiting] = await Promise.all([
		getWatchlist(),
		getWatchedIds(),
		getDroppedIds().catch(() => new Set<number>()),
		waitingWatchlist()
	]);
	const ids = (type: MediaType) => [
		...watchlist.filter((i) => i.type === type).map((i) => i.tmdbId),
		...waiting.filter((w) => w.on && w.type === type).map((w) => w.id)
	];
	return {
		at,
		movies: ids('movie'),
		shows: ids('show'),
		following: [...watched.shows].filter((id) => !dropped.has(id))
	};
}

/**
 * Every film and show you've watched, most recently watched first. Feeds
 * Discover's recommendations. Cached until you watch something (0.9.0).
 */
export function getWatchedTitles() {
	return cachedKept(`${prefix()}watched-titles`, LIBRARY_TTL, async () => {
		const titles = await provider().watchedTitles();
		return titles.sort((a, b) => b.lastWatched.localeCompare(a.lastWatched));
	});
}

/** Watchlist / watched flags for one title. Two cached lookups, shared by every page. */
export async function libraryStatus(type: MediaType, tmdbId: number) {
	const [watchlist, watched, waiting] = await Promise.all([
		getWatchlist(),
		getWatchedIds(),
		waitingWatchlist()
	]);
	return {
		onWatchlist:
			watchlist.some((i) => i.type === type && i.tmdbId === tmdbId) ||
			waiting.some((w) => w.on && w.type === type && w.id === tmdbId),
		watched: (type === 'movie' ? watched.movies : watched.shows).has(tmdbId)
	};
}

// ---------------------------------------------------------------------------
// Per-title watch state, for editing (Phase 6)
// ---------------------------------------------------------------------------

/** Every recorded play of a film, newest first. Cached until the change check says it changed (0.9.0). */
export function getMoviePlays(tmdbId: number) {
	return cached(`${prefix()}plays:movie:${tmdbId}`, LIBRARY_TTL, (): Promise<Play[]> =>
		provider().moviePlays(tmdbId)
	);
}

/**
 * Which of a show's episodes you've watched, as "season:episode" keys (TMDB
 * numbering). Cached until the change check says it changed (0.9.0).
 */
export function getShowProgress(
	tmdbId: number,
	episodes: { id: number; season: number; number: number }[]
) {
	return cached(`${prefix()}episodes-watched:${tmdbId}`, LIBRARY_TTL, () =>
		provider().showProgress(tmdbId, episodes)
	);
}

/** TMDB ids of shows you've dropped (or put on hold). Cached until the change check says it changed (0.9.0). */
export function getDroppedIds() {
	return keptAs(
		`${prefix()}dropped:v2`,
		LIBRARY_TTL,
		() => provider().droppedIds(),
		(set) => [...set],
		(ids) => new Set(ids)
	);
}
