/**
 * Browser-safe shapes for the Home page (Home redesign, 0.8.0).
 *
 * The page's first paint uses Up Next and the calendar. Everything here is
 * extra (artwork, the film row, tonight's pick, the week's count), so the
 * server sends it a moment later and the page fills it in.
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import { freshness, hasAired, type LibraryItem, type UpNextItem } from '#lib/library.ts';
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

/** A released title on your watchlist, ready to play ("Your watchlist", black glass look). */
export type ToWatch = FilmToStart & { type: MediaType };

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
	/** Wide artwork for Coming up, by "show-101". */
	wide: Record<string, string | null>;
	/** "Your watchlist": null when the tracker couldn't say, or it's not on Home. */
	toWatch: ToWatch[] | null;
	/** Nothing on the watchlist at all, rather than nothing that's out yet. */
	watchlistEmpty: boolean;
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

/** How many titles Coming up, Your watchlist and Trending show (black glass look). */
export const COMING_UP_COUNT = 4;
export const TO_WATCH_COUNT = 12;
export const TRENDING_COUNT = 10;

/** The soonest date for each of your titles, leaving out an episode you can already play. */
export function comingUpRows(
	events: CalendarEvent[],
	upNext: UpNextItem[],
	today: string,
	now = Date.now()
): CalendarEvent[] {
	// Out today and already in Up Next: it's not "coming up" any more.
	const playable = new Map(
		upNext.filter((i) => i.code && hasAired(i, now)).map((i) => [i.tmdbId, i.code])
	);
	// A season out in one go is one row, "S03E01–E08": compare with its first episode.
	const canPlay = (e: CalendarEvent) => {
		const next = e.type === 'show' ? playable.get(e.tmdbId) : undefined;
		if (!next || !e.code) return false;
		return next.localeCompare(e.code.split('–')[0], 'en', { numeric: true }) >= 0;
	};
	const seen = new Set<string>();
	return events
		.filter((e) => e.date >= today && !canPlay(e))
		.toSorted((a, b) => a.date.localeCompare(b.date))
		.filter((e) => {
			const key = `${e.type}-${e.tmdbId}`;
			return !seen.has(key) && seen.add(key);
		})
		.slice(0, COMING_UP_COUNT);
}

/** The top of both trending charts, shows and films taking turns. */
export function trendingRows(chart: { movies: LibraryItem[]; shows: LibraryItem[] }) {
	const rows: Pick<LibraryItem, 'type' | 'tmdbId' | 'title' | 'year' | 'posterPath'>[] = [];
	for (let i = 0; i < TRENDING_COUNT; i++) {
		for (const item of [chart.shows[i], chart.movies[i]]) {
			if (!item) continue;
			const { type, tmdbId, title, year, posterPath } = item;
			rows.push({ type, tmdbId, title, year, posterPath });
		}
	}
	return rows.slice(0, TRENDING_COUNT);
}
