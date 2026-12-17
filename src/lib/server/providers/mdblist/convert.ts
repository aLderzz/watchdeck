/**
 * MDBList's answers, and how they become Watchdeck's own shapes.
 * (Moved here from library.ts, calendar.ts and discover.ts in Trakt
 * integration session 1, so those files no longer depend on MDBList.)
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import type { LibraryItem, LikedList } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import type { TitleRatings } from '#lib/ratings.ts';
import { DAY } from '../../cache';
import { primeOnDisk } from '../../disk-cache';

/** Ratings are shared by everyone, kept on disk for 7 days (the most MDBList allows). */
export const RATINGS_STORE = 'mdblist-ratings';
export const RATINGS_TTL = 7 * DAY;

/** MDBList returns full TMDB image URLs; keep just the path so we can pick a size. */
export function tmdbPath(urlOrPath: string | null | undefined): string | null {
	if (!urlOrPath) return null;
	if (urlOrPath.startsWith('/')) return urlOrPath;
	const match = /\/t\/p\/[^/]+(\/.+)$/.exec(urlOrPath);
	return match ? match[1] : null;
}

const toType = (mediatype: string): MediaType | null =>
	mediatype === 'movie' ? 'movie' : mediatype === 'show' ? 'show' : null;

// ---------------------------------------------------------------------------
// Lists and watchlist
// ---------------------------------------------------------------------------

type RawRating = {
	source: string;
	value: number | null;
	score: number | null;
	votes: number | null;
};

export type RawListItem = {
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

export const LIST_PARAMS = {
	limit: '1000',
	unified: 'true',
	append_to_response: 'poster,ratings_all,genres'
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

/**
 * List items → LibraryItem. List and watchlist responses include every
 * rating, which we copy into the ratings disk cache so their detail pages
 * cost no extra request.
 */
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

export type RawLikedList = {
	id: number;
	name: string;
	user_name: string;
	items: number;
	mediatype: string | null;
	poster?: string[];
};

export function toLikedList(raw: RawLikedList): LikedList {
	return {
		id: raw.id,
		name: raw.name,
		owner: raw.user_name,
		itemCount: raw.items,
		mediatype: raw.mediatype,
		posters: (raw.poster ?? []).map(tmdbPath).filter((p): p is string => p !== null)
	};
}

// ---------------------------------------------------------------------------
// Up Next
// ---------------------------------------------------------------------------

export type RawEpisode = {
	season: number | null;
	episode: number | null;
	display_code: string | null;
	title: string | null;
	air_date: string | null;
	runtime?: number | null;
	still?: string | null;
};

export type RawUpNext = {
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

export function episodeLabel(ep: RawEpisode): string {
	const code = ep.display_code ?? (ep.season ? `S${ep.season}` : '');
	if (ep.season === 1 && ep.episode === 1) return `${code} · Series premiere`;
	if (ep.episode === 1) return `${code} · Season premiere`;
	return code || 'New episode';
}

// ---------------------------------------------------------------------------
// History and watched marks
// ---------------------------------------------------------------------------

export type RawWatchedMovie = {
	last_watched_at: string;
	movie: { title: string; ids: { tmdb: number }; poster?: string | null };
};

export type RawWatchedEpisode = {
	last_watched_at: string;
	episode: {
		season: number;
		number: number;
		name: string | null;
		show: { title: string; ids: { tmdb: number } };
	};
};

export type IdsOnly = {
	movies?: { tmdb: number }[];
	shows?: { tmdb: number; completed?: boolean }[];
};

export type RawWatchedTitle = {
	last_watched_at: string;
	movie?: { title: string; ids?: { tmdb?: number } };
	show?: { title: string; ids?: { tmdb?: number } };
};

export type RawPlay = {
	play_id: number;
	watched_at: string;
	season_num?: number;
	episode_num?: number;
};

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

export type RawEvent = {
	id: string;
	type: 'movie' | 'show' | 'episode';
	release_type: 'release' | 'digital' | 'physical' | 'episode' | 'watched';
	start: string;
	title: string;
	episode_title?: string | null;
	show_tmdb?: number;
	tmdb?: number;
	season_number?: number | null;
	episode_number?: number | null;
	display_code?: string | null;
	is_season_premiere?: boolean;
	is_season_finale?: boolean;
	is_mid_season_finale?: boolean;
	release_detail?: string | null;
	poster?: string | null;
	is_watchlist?: boolean;
	providers?: { id: number; name: string; logo: string | null }[];
};

function episodeTag(e: RawEvent): string | null {
	if (e.season_number === 1 && e.episode_number === 1) return 'Series premiere';
	if (e.is_season_premiere) return 'Season premiere';
	if (e.is_season_finale) return 'Season finale';
	if (e.is_mid_season_finale) return 'Mid-season finale';
	return null;
}

export function toEvent(e: RawEvent): CalendarEvent | null {
	const base = {
		id: e.id,
		date: e.start.slice(0, 10),
		title: e.title,
		posterPath: tmdbPath(e.poster),
		providers: (e.providers ?? []).map((p) => ({
			id: p.id,
			name: p.name,
			logoPath: tmdbPath(p.logo)
		})),
		onWatchlist: e.is_watchlist ?? false,
		count: 1
	};
	const tmdbId = e.show_tmdb ?? e.tmdb;
	if (!tmdbId) return null;

	if (e.type === 'episode') {
		return {
			...base,
			type: 'show',
			tmdbId,
			code: e.display_code ?? null,
			episodeTitle: e.episode_title ?? null,
			tag: episodeTag(e),
			detail: null
		};
	}
	if (e.type === 'show' && e.release_type === 'release') {
		return {
			...base,
			type: 'show',
			tmdbId,
			code: null,
			episodeTitle: null,
			tag: 'Series premiere',
			detail: null
		};
	}
	// Films: digital releases only (when you can watch at home).
	if (e.type === 'movie' && e.release_type === 'digital') {
		return {
			...base,
			type: 'movie',
			tmdbId,
			code: null,
			episodeTitle: null,
			tag: 'Digital release',
			detail: e.release_detail ?? null
		};
	}
	return null;
}

/**
 * MDBList sends a show's premiere both as a "release" event and as its first
 * episodes, sometimes a day apart (timezones). Keep the episodes, which say more.
 */
export function dropDuplicatePremieres(events: CalendarEvent[]): CalendarEvent[] {
	const dayMs = 86_400_000;
	const episodeDays = new Map<number, number[]>();
	for (const e of events) {
		if (e.type === 'show' && e.code) {
			episodeDays.set(e.tmdbId, [...(episodeDays.get(e.tmdbId) ?? []), Date.parse(e.date)]);
		}
	}
	return events.filter((e) => {
		if (e.type !== 'show' || e.code) return true;
		const days = episodeDays.get(e.tmdbId) ?? [];
		return !days.some((d) => Math.abs(d - Date.parse(e.date)) <= dayMs);
	});
}

// ---------------------------------------------------------------------------
// Streaming charts (JustWatch, via MDBList)
// ---------------------------------------------------------------------------

export type RawChart = {
	results: {
		rank: number;
		title: string;
		year?: number | null;
		poster?: string | null;
		mediatype?: string;
		ids?: { tmdb?: number };
		score?: number | null;
	}[];
};

export function chartItems(data: RawChart, type: MediaType): LibraryItem[] {
	return data.results.flatMap((r): LibraryItem[] => {
		const tmdbId = r.ids?.tmdb;
		if (!tmdbId) return [];
		return [
			{
				type,
				tmdbId,
				title: r.title,
				year: r.year ?? null,
				posterPath: tmdbPath(r.poster),
				score: r.score && r.score > 0 ? r.score : null,
				releaseDate: null,
				addedAt: null,
				comingUp: null,
				rank: r.rank
			}
		];
	});
}
