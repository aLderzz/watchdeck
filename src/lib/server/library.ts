/**
 * The user's MDBList library: watchlist, Up Next, upcoming episodes, history
 * and liked lists (read-only).
 *
 * Quota: each function is one MDBList request (two for history), cached in
 * memory for 15 minutes. List/watchlist responses include every rating, which
 * we copy into the ratings disk cache so their detail pages cost nothing.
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
import type { TitleRatings } from '#lib/ratings.ts';
import { cached, cachedKept, invalidate, MINUTE } from './cache';
import { primeOnDisk } from './disk-cache';
import { get, RATINGS_STORE, RATINGS_TTL } from './mdblist';
import { region, userPrefix } from './session';
import { getPosterPath } from './tmdb';

export const LIBRARY_TTL = 15 * MINUTE;
/** Cache-key prefix for the signed-in person's library (kept apart per account). */
export const prefix = () => `${userPrefix()}library:`;

/** Forget cached library data so the next load fetches fresh (Settings › Resync). */
export function refreshLibrary(): void {
	invalidate(prefix());
}

// ---------------------------------------------------------------------------
// Shared parsing
// ---------------------------------------------------------------------------

/** MDBList returns full TMDB image URLs; keep just the path so we can pick a size. */
export function tmdbPath(urlOrPath: string | null | undefined): string | null {
	if (!urlOrPath) return null;
	if (urlOrPath.startsWith('/')) return urlOrPath;
	const match = /\/t\/p\/[^/]+(\/.+)$/.exec(urlOrPath);
	return match ? match[1] : null;
}

const toType = (mediatype: string): MediaType | null =>
	mediatype === 'movie' ? 'movie' : mediatype === 'show' ? 'show' : null;

type RawRating = {
	source: string;
	value: number | null;
	score: number | null;
	votes: number | null;
};

type RawListItem = {
	mediatype: string;
	ids?: { tmdb?: number };
	id: number;
	title: string;
	release_year?: number | null;
	release_date?: string | null;
	poster?: string | null;
	ratings?: RawRating[];
	watchlist_at?: string | null;
	genres?: (string | { title?: string; name?: string })[];
};

/** List responses come either as one array (unified=true) or split by type. */
export function itemsOf(body: unknown): RawListItem[] {
	if (Array.isArray(body)) return body as RawListItem[];
	const b = body as { movies?: RawListItem[]; shows?: RawListItem[] };
	return [...(b.movies ?? []), ...(b.shows ?? [])];
}

function ratingsOf(raw: RawRating[]): TitleRatings {
	const mdb = raw.find((r) => r.source === 'mdblist');
	return {
		// MDBList uses 0 or -1 for "not enough data".
		score: mdb?.score && mdb.score > 0 ? mdb.score : null,
		ratings: raw
			.filter((r) => r.source !== 'mdblist' && r.value !== null)
			.map((r) => ({ source: r.source, value: r.value as number, votes: r.votes }))
	};
}

export function toLibraryItems(raw: RawListItem[]): LibraryItem[] {
	return raw.flatMap((item): LibraryItem[] => {
		const type = toType(item.mediatype);
		const tmdbId = item.ids?.tmdb ?? item.id;
		if (!type || !tmdbId) return [];

		let score: number | null = null;
		if (item.ratings?.length) {
			const ratings = ratingsOf(item.ratings);
			score = ratings.score;
			void primeOnDisk(RATINGS_STORE, `${type}:${tmdbId}`, RATINGS_TTL, ratings);
		}

		return [
			{
				type,
				tmdbId,
				title: item.title,
				year: item.release_year ?? null,
				posterPath: tmdbPath(item.poster),
				score,
				releaseDate: item.release_date ?? null,
				addedAt: item.watchlist_at ?? null,
				comingUp: null,
				genres: (item.genres ?? [])
					.map((g) => (typeof g === 'string' ? g : (g.title ?? g.name ?? '')))
					.filter(Boolean)
			}
		];
	});
}

export const LIST_PARAMS = {
	limit: '1000',
	unified: 'true',
	append_to_response: 'poster,ratings_all,genres'
};

/** Liked lists refresh about once a day, so their items can be cached longer. */
export const LIST_TTL = 6 * 60 * MINUTE;

// ---------------------------------------------------------------------------
// Upcoming episodes (for "airing soon")
// ---------------------------------------------------------------------------

type RawEpisode = {
	season: number | null;
	episode: number | null;
	display_code: string | null;
	title: string | null;
	air_date: string | null;
	runtime?: number | null;
	still?: string | null;
};

type RawUpNext = {
	show: {
		ids: { tmdb: number };
		title: string;
		year?: number | null;
		poster?: string | null;
		providers?: { id: number; name: string; logo: string | null }[];
	};
	next_episode: RawEpisode | null;
	progress?: { watched_episode_count: number; total_episode_count: number };
	is_newly_aired?: boolean;
	last_watched_at?: string | null;
};

function episodeLabel(ep: RawEpisode): string {
	const code = ep.display_code ?? (ep.season ? `S${ep.season}` : '');
	if (ep.season === 1 && ep.episode === 1) return `${code} · Series premiere`;
	if (ep.episode === 1) return `${code} · Season premiere`;
	return code || 'New episode';
}

/** Next future episode for every followed or watchlisted show, keyed by TMDB id. */
export function getUpcomingEpisodes() {
	return cached(`${prefix()}upcoming`, LIBRARY_TTL, async () => {
		const { data } = await get<{ items: RawUpNext[] }>('/upnext/upcoming/episodes', {
			days: '90',
			limit: '100',
			air_date_format: 'instant'
		});
		const map = new Map<number, ComingUp>();
		for (const item of data.items) {
			const ep = item.next_episode;
			if (ep?.air_date) map.set(item.show.ids.tmdb, { date: ep.air_date, label: episodeLabel(ep) });
		}
		return map;
	});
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

/** The whole watchlist (up to 1,000 titles) in one request, with ratings and posters. */
export function getWatchlist() {
	return cachedKept(`${prefix()}watchlist`, LIBRARY_TTL, async () => {
		const { data } = await get<unknown>('/watchlist/items', { ...LIST_PARAMS, sort: 'added' });
		return toLibraryItems(itemsOf(data));
	});
}

/** Watchlist with "coming up" filled in. Episodes are optional: if that call fails we still return the list. */
export async function getWatchlistWithUpcoming(): Promise<LibraryItem[]> {
	const [items, episodes] = await Promise.all([
		getWatchlist(),
		getUpcomingEpisodes().catch(() => new Map<number, ComingUp>())
	]);
	return items.map((item) => ({ ...item, comingUp: comingUpFor(item, episodes) }));
}

type RawLikedList = {
	id: number;
	name: string;
	user_name: string;
	items: number;
	mediatype: string | null;
	poster?: string[];
};

function toLikedList(raw: RawLikedList): LikedList {
	return {
		id: raw.id,
		name: raw.name,
		owner: raw.user_name,
		itemCount: raw.items,
		mediatype: raw.mediatype,
		posters: (raw.poster ?? []).map(tmdbPath).filter((p): p is string => p !== null)
	};
}

/** Lists by other users that you've liked, most recently liked first. */
export function getLikedLists() {
	return cached(`${prefix()}liked`, LIBRARY_TTL, async () => {
		const { data } = await get<{ lists: RawLikedList[] }>('/lists/liked', {
			limit: '100',
			append_to_response: 'poster'
		});
		return data.lists.map(toLikedList);
	});
}

/** A list's details: from the liked-lists cache when possible, else one request. */
export async function getListInfo(id: number): Promise<LikedList> {
	const liked = await getLikedLists().catch(() => [] as LikedList[]);
	const found = liked.find((l) => l.id === id);
	if (found) return found;
	return cached(`${prefix()}list-info:${id}`, LIBRARY_TTL, async () => {
		const { data } = await get<RawLikedList | RawLikedList[]>(`/lists/${id}`);
		return toLikedList(Array.isArray(data) ? data[0] : data);
	});
}

/** All items of a list (up to 1,000) in one request. */
export function getListItems(id: number) {
	return cached(`${prefix()}list:${id}`, LIST_TTL, async () => {
		const { data } = await get<unknown>(`/lists/${id}/items`, LIST_PARAMS);
		return toLibraryItems(itemsOf(data));
	});
}

// ---------------------------------------------------------------------------
// Up Next
// ---------------------------------------------------------------------------

/** Shows you're partway through, with the next episode and UK streaming services. */
export function getUpNext() {
	return cachedKept(`${prefix()}upnext:v2`, LIBRARY_TTL, async (): Promise<UpNextItem[]> => {
		// 100 per page; page through with offset (capped at 1,000 shows).
		const items: RawUpNext[] = [];
		for (let offset = 0; offset < 1000; offset += 100) {
			const { data } = await get<{ items: RawUpNext[]; has_more?: boolean }>('/upnext', {
				limit: '100',
				offset: String(offset),
				air_date_format: 'instant',
				append_to_response: 'providers',
				region: region()
			});
			items.push(...data.items);
			if (!data.has_more || data.items.length === 0) break;
		}
		return items.flatMap((item) => {
			const ep = item.next_episode;
			if (!ep) return [];
			return [
				{
					tmdbId: item.show.ids.tmdb,
					title: item.show.title,
					posterPath: tmdbPath(item.show.poster),
					code: ep.display_code ?? '',
					season: ep.season,
					episode: ep.episode,
					episodeTitle: ep.title,
					airDate: ep.air_date,
					isNew: item.is_newly_aired ?? false,
					lastWatchedAt: item.last_watched_at ?? null,
					watched: item.progress?.watched_episode_count ?? 0,
					total: item.progress?.total_episode_count ?? 0,
					providers: (item.show.providers ?? []).map((p) => ({
						id: p.id,
						name: p.name,
						logoPath: tmdbPath(p.logo)
					}))
				}
			];
		});
	});
}

// ---------------------------------------------------------------------------
// History and "watched" marks
// ---------------------------------------------------------------------------

type RawWatchedMovie = {
	last_watched_at: string;
	movie: { title: string; ids: { tmdb: number }; poster?: string | null };
};
type RawWatchedEpisode = {
	last_watched_at: string;
	episode: {
		season: number;
		number: number;
		name: string | null;
		show: { title: string; ids: { tmdb: number } };
	};
};

/** Recently watched films and episodes, newest first (two requests: one per type). */
export function getHistory() {
	return cachedKept(`${prefix()}history`, LIBRARY_TTL, async (): Promise<HistoryEntry[]> => {
		const params = { limit: '100', append_to_response: 'poster' };
		const [movies, episodes] = await Promise.all([
			get<{ movies?: RawWatchedMovie[] }>('/sync/watched', { ...params, mediatype: 'movie' }),
			get<{ episodes?: RawWatchedEpisode[] }>('/sync/watched', { ...params, mediatype: 'episode' })
		]);
		const pad = (n: number) => String(n).padStart(2, '0');
		const entries: HistoryEntry[] = [
			...(movies.data.movies ?? []).map((m) => ({
				type: 'movie' as const,
				tmdbId: m.movie.ids.tmdb,
				title: m.movie.title,
				detail: null,
				posterPath: tmdbPath(m.movie.poster),
				watchedAt: m.last_watched_at
			})),
			...(episodes.data.episodes ?? []).map((e) => ({
				type: 'show' as const,
				tmdbId: e.episode.show.ids.tmdb,
				title: e.episode.show.title,
				detail: `S${pad(e.episode.season)}E${pad(e.episode.number)}${e.episode.name ? ` · ${e.episode.name}` : ''}`,
				posterPath: null as string | null, // filled in below
				watchedAt: e.last_watched_at
			}))
		];
		const recent = entries
			.sort((a, b) => Date.parse(b.watchedAt) - Date.parse(a.watchedAt))
			.slice(0, 100);
		// MDBList only sends the episode still; fetch each show's poster from TMDB (cached for weeks).
		const showIds = [...new Set(recent.filter((e) => e.type === 'show').map((e) => e.tmdbId))];
		const posters = new Map(
			await Promise.all(
				showIds.map(async (id) => [id, await getPosterPath('show', id).catch(() => null)] as const)
			)
		);
		return recent.map((e) =>
			e.type === 'show' ? { ...e, posterPath: posters.get(e.tmdbId) ?? null } : e
		);
	});
}

type IdsOnly = {
	movies?: { tmdb: number }[];
	shows?: { tmdb: number; completed?: boolean }[];
};

/**
 * For every show you've started that hasn't ended: "progress" when aired episodes
 * are left to watch, "new-season" / "new-episode" when you were caught up and
 * something new aired in the last few weeks (Phase 12), or "caught-up" when you've
 * watched everything that has aired so far. Ended shows aren't listed; they're
 * simply "watched".
 *
 * MDBList's `completed` flag stays false until a show ends, so on its own it can't
 * tell "behind" from "waiting for the next season". Up Next's next episode can:
 * if it hasn't aired yet (or the show isn't in Up Next), you're caught up.
 */
export async function getShowStates(): Promise<Record<number, ShowState>> {
	const [ids, upNext, dropped] = await Promise.all([
		getWatchedIds(),
		getUpNext(),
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
export function getWatchedIds() {
	return cached(`${prefix()}watched-ids`, LIBRARY_TTL, async () => {
		const [movies, shows] = await Promise.all([
			get<IdsOnly>('/sync/watched', { extended: 'ids_only', mediatype: 'movie', limit: '1000' }),
			get<IdsOnly>('/sync/watched', { extended: 'ids_only', mediatype: 'show', limit: '1000' })
		]);
		return {
			movies: new Set((movies.data.movies ?? []).map((m) => m.tmdb)),
			shows: new Set((shows.data.shows ?? []).map((s) => s.tmdb)),
			/** Started but not finished: unwatched episodes have aired, or you're waiting on more. */
			showsInProgress: new Set(
				(shows.data.shows ?? []).filter((s) => s.completed === false).map((s) => s.tmdb)
			)
		};
	});
}

/** Watchlist / watched flags for one title. Two cached lookups, shared by every page. */
type RawWatchedTitle = {
	last_watched_at: string;
	movie?: { title: string; ids?: { tmdb?: number } };
	show?: { title: string; ids?: { tmdb?: number } };
};

export type WatchedTitle = { type: MediaType; tmdbId: number; title: string; lastWatched: string };

/**
 * Every film and show you've watched, most recently watched first. Two MDBList
 * requests, cached 6 hours: it feeds Discover's recommendations, which don't
 * need to change by the minute.
 */
export function getWatchedTitles() {
	return cached(`${prefix()}watched-titles`, LIST_TTL, async () => {
		const [movies, shows] = await Promise.all([
			get<{ movies?: RawWatchedTitle[] }>('/sync/watched', { mediatype: 'movie', limit: '1000' }),
			get<{ shows?: RawWatchedTitle[] }>('/sync/watched', { mediatype: 'show', limit: '1000' })
		]);
		const out: WatchedTitle[] = [];
		for (const [type, rows] of [
			['movie', movies.data.movies ?? []],
			['show', shows.data.shows ?? []]
		] as const) {
			for (const row of rows) {
				const item = row.movie ?? row.show;
				const tmdbId = item?.ids?.tmdb;
				if (item && tmdbId) {
					out.push({ type, tmdbId, title: item.title, lastWatched: row.last_watched_at });
				}
			}
		}
		return out.sort((a, b) => b.lastWatched.localeCompare(a.lastWatched));
	});
}

export async function libraryStatus(type: MediaType, tmdbId: number) {
	const [watchlist, watched] = await Promise.all([getWatchlist(), getWatchedIds()]);
	return {
		onWatchlist: watchlist.some((i) => i.type === type && i.tmdbId === tmdbId),
		watched: (type === 'movie' ? watched.movies : watched.shows).has(tmdbId)
	};
}

// ---------------------------------------------------------------------------
// Per-title watch state, for editing (Phase 6)
// ---------------------------------------------------------------------------

export type Play = { playId: number; watchedAt: string };

type RawPlays = {
	truncated?: boolean;
	plays: {
		play_id: number;
		watched_at: string;
		season_num?: number;
		episode_num?: number;
	}[];
};

/** Every recorded play of a film, newest first. One request, cached 15 minutes. */
export function getMoviePlays(tmdbId: number) {
	return cached(`${prefix()}plays:movie:${tmdbId}`, LIBRARY_TTL, async (): Promise<Play[]> => {
		const { data } = await get<RawPlays>(`/sync/history/movie/tmdb/${tmdbId}`);
		return data.plays.map((p) => ({ playId: p.play_id, watchedAt: p.watched_at }));
	});
}

/**
 * Which of a show's episodes you've watched, as "season:episode" keys (TMDB
 * numbering). Asks MDBList for each episode's watched state, which updates
 * the moment you tick (history lags behind). One request per 100 aired
 * episodes, cached 15 minutes.
 */
export function getShowProgress(
	tmdbId: number,
	episodes: { id: number; season: number; number: number }[]
) {
	return cached(`${prefix()}episodes-watched:${tmdbId}`, LIBRARY_TTL, async () => {
		const byId = new Map(episodes.map((e) => [e.id, `${e.season}:${e.number}`]));
		const ids = [...byId.keys()];
		const chunks: number[][] = [];
		for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
		const results = await Promise.all(
			chunks.map((chunk) =>
				get<{ items: { id: number; watched: boolean }[] }>(
					'/sync/state/episode/tmdb',
					{},
					{ ids: chunk }
				)
			)
		);
		return results.flatMap(({ data }) =>
			data.items.flatMap((i) => (i.watched && byId.has(i.id) ? [byId.get(i.id)!] : []))
		);
	});
}

/** TMDB ids of shows you've dropped (or put on hold). One request, cached 15 minutes. */
export function getDroppedIds() {
	return cached(`${prefix()}dropped`, LIBRARY_TTL, async () => {
		const { data } = await get<{ shows?: { show: { ids: { tmdb?: number } } }[] }>(
			'/sync/dropped',
			{ limit: '1000' }
		);
		return new Set((data.shows ?? []).flatMap((s) => s.show.ids.tmdb ?? []));
	});
}
