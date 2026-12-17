/**
 * Browser-safe shapes for the Home page (Home redesign, 0.8.0).
 *
 * The page's first paint uses Up Next and the calendar. Everything here is
 * extra (artwork, the film row, tonight's pick, the week's count), so the
 * server sends it a moment later and the page fills it in.
 */
import { freshness, hasAired, type UpNextItem } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';

/** A watchlist film you could start tonight ("Start a film" row). */
export type FilmToStart = {
	tmdbId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	/** First subscription service it streams on in your region, if any. */
	streamingOn: string | null;
};

/** One suggestion for "Pick for tonight". */
export type TonightPick = {
	type: MediaType;
	tmdbId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	/** e.g. "Film · 2016 · 1h 56m · Sci-fi, Drama". */
	meta: string;
	/** Why it was picked, e.g. "Fits your taste for Sci-Fi and Drama." */
	why: string;
};

/** What you watched in the last 7 days (the header's small count). */
export type WeekCount = { episodes: number; films: number };

export type HomeExtras = {
	/** Show backdrops for the Continue watching row, by TMDB id. */
	backdrops: Record<number, string | null>;
	/** The Up next card's episode still (left out when spoilers are hidden). */
	heroStill: string | null;
	films: FilmToStart[];
	picks: TonightPick[];
	week: WeekCount | null;
};

/**
 * Up Next in Home's order: shows with something new since you caught up come
 * first (newest first), then the rest by when you last watched them. Shows
 * whose next episode hasn't aired yet are left out: you're caught up on them.
 * The first item is the big Up next card; the rest make the Continue row.
 */
export function homeOrder(items: UpNextItem[], now = Date.now()): UpNextItem[] {
	const aired = items.filter((i) => hasAired(i, now));
	const fresh = aired
		.filter((i) => freshness(i, now))
		.toSorted((a, b) => (b.airDate ?? '').localeCompare(a.airDate ?? ''));
	const rest = aired
		.filter((i) => !freshness(i, now))
		.toSorted((a, b) => (b.lastWatchedAt ?? '').localeCompare(a.lastWatchedAt ?? ''));
	return [...fresh, ...rest];
}

/** How many shows the Continue row shows (after the Up next card). */
export const CONTINUE_COUNT = 12;
