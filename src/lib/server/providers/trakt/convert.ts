/**
 * Trakt's answers, and how they become Watchdeck's own shapes (Trakt
 * integration, session 3). Docs: https://developer.trakt.tv
 *
 * Artwork never comes from Trakt: Trakt's rules say not to keep using its
 * images, and Watchdeck picks TMDB sizes anyway. So posters start as null here
 * and index.ts fills them in from TMDB (cached for weeks).
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import type { ComingUp, LibraryItem } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';

export type Ids = { trakt?: number; slug?: string; imdb?: string | null; tmdb?: number | null };

export type TMovie = {
	title: string;
	year?: number | null;
	ids: Ids;
	released?: string | null;
	genres?: string[] | null;
	rating?: number | null;
	votes?: number | null;
};

export type TShow = {
	title: string;
	year?: number | null;
	ids: Ids;
	first_aired?: string | null;
	genres?: string[] | null;
	rating?: number | null;
	votes?: number | null;
	/** "returning series", "ended", "canceled"… (extended=full). */
	status?: string | null;
};

export type TEpisode = {
	season: number;
	number: number;
	title?: string | null;
	ids?: Ids;
	first_aired?: string | null;
	episode_type?: string | null;
};

/** A list or watchlist row: one movie or show, with when it was added. */
export type TListRow = {
	id?: number;
	rank?: number;
	listed_at?: string;
	type?: string;
	movie?: TMovie;
	show?: TShow;
};

export type TList = {
	name: string;
	item_count?: number;
	ids: { trakt: number; slug?: string };
	user?: { username?: string };
};

export type TProgress = {
	aired: number;
	completed: number;
	last_watched_at?: string | null;
	next_episode?: TEpisode | null;
};

export type TCalendarShow = { first_aired: string; episode: TEpisode; show: TShow };
export type TCalendarMovie = { released: string; movie: TMovie };

/** Trakt's genre slugs ("science-fiction") as names ("Science Fiction"). */
export const genreName = (slug: string) =>
	slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/** Trakt rates 0–10; Watchdeck's score is 0–100 (as MDBList's was). */
export const scoreOf = (rating: number | null | undefined) =>
	rating && rating > 0 ? Math.round(rating * 10) : null;

export const pad = (n: number) => String(n).padStart(2, '0');
export const episodeCode = (e: Pick<TEpisode, 'season' | 'number'>) =>
	`S${pad(e.season)}E${pad(e.number)}`;

/** One movie or show → LibraryItem (poster filled in later from TMDB). */
export function toItem(
	type: MediaType,
	media: TMovie | TShow | undefined,
	addedAt: string | null = null
): LibraryItem | null {
	const tmdbId = media?.ids.tmdb;
	if (!media || !tmdbId) return null;
	const date = type === 'movie' ? (media as TMovie).released : (media as TShow).first_aired;
	return {
		type,
		tmdbId,
		title: media.title,
		year: media.year ?? null,
		posterPath: null,
		score: scoreOf(media.rating),
		releaseDate: date ? date.slice(0, 10) : null,
		addedAt,
		comingUp: null,
		genres: (media.genres ?? []).map(genreName)
	};
}

/** List rows (watchlist, lists, charts) → LibraryItems, skipping seasons and episodes. */
export function rowsToItems(rows: TListRow[]): LibraryItem[] {
	return rows.flatMap((row) => {
		const item = row.movie
			? toItem('movie', row.movie, row.listed_at ?? null)
			: row.show
				? toItem('show', row.show, row.listed_at ?? null)
				: null;
		return item ? [item] : [];
	});
}

/** "S02E01 · Season premiere", the label used for "airing soon". */
export function episodeLabel(e: TEpisode): string {
	const code = episodeCode(e);
	if (e.season === 1 && e.number === 1) return `${code} · Series premiere`;
	if (e.number === 1) return `${code} · Season premiere`;
	return code;
}

/** Trakt's episode type → the tag the Calendar shows. */
function episodeTag(e: TEpisode): string | null {
	switch (e.episode_type) {
		case 'series_premiere':
			return 'Series premiere';
		case 'season_premiere':
		case 'mid_season_premiere':
			return 'Season premiere';
		case 'season_finale':
			return 'Season finale';
		case 'series_finale':
			return 'Series finale';
		case 'mid_season_finale':
			return 'Mid-season finale';
	}
	if (e.season === 1 && e.number === 1) return 'Series premiere';
	if (e.number === 1) return 'Season premiere';
	return null;
}

/**
 * Calendar rows → CalendarEvents. Trakt gives UTC times; the day is taken in
 * UTC, which matches UK days in winter (and is at most an hour off in summer).
 */
export function showEvent(row: TCalendarShow, watchlist: Set<string>): CalendarEvent | null {
	const tmdbId = row.show.ids.tmdb;
	if (!tmdbId) return null;
	return {
		id: `ep-${row.episode.ids?.trakt ?? `${tmdbId}-${episodeCode(row.episode)}`}`,
		date: row.first_aired.slice(0, 10),
		type: 'show',
		tmdbId,
		title: row.show.title,
		code: episodeCode(row.episode),
		episodeTitle: row.episode.title ?? null,
		tag: episodeTag(row.episode),
		detail: null,
		posterPath: null,
		providers: [],
		onWatchlist: watchlist.has(`show:${tmdbId}`),
		count: 1
	};
}

export function movieEvent(row: TCalendarMovie, watchlist: Set<string>): CalendarEvent | null {
	const tmdbId = row.movie.ids.tmdb;
	if (!tmdbId) return null;
	return {
		id: `mv-${row.movie.ids.trakt ?? tmdbId}`,
		date: row.released.slice(0, 10),
		type: 'movie',
		tmdbId,
		title: row.movie.title,
		code: null,
		episodeTitle: null,
		tag: 'Digital release',
		detail: null,
		posterPath: null,
		providers: [],
		onWatchlist: watchlist.has(`movie:${tmdbId}`),
		count: 1
	};
}

/** The next aired-or-not episode as an Up Next "coming up" entry. */
export function comingUp(row: TCalendarShow): ComingUp {
	return { date: row.first_aired, label: episodeLabel(row.episode) };
}
