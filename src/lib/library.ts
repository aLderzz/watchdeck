/**
 * Browser-safe types for the user's MDBList library (watchlist, Up Next,
 * history, liked lists) plus date helpers for "airing soon" labels.
 */
import type { MediaType } from '#lib/media.ts';

/** A dated event that makes a title worth highlighting. */
export type ComingUp = {
	/** ISO date or instant. */
	date: string;
	/** e.g. "S02E01 · Season premiere", "Series premiere", "Film release". */
	label: string;
};

/** A title on the watchlist or in a list. */
export type LibraryItem = {
	type: MediaType;
	tmdbId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	/** MDBList combined score 0–100, if known. */
	score: number | null;
	releaseDate: string | null;
	/** When it was added to the watchlist (watchlist only). */
	addedAt: string | null;
	/** Set when something is coming up within the highlight window. */
	comingUp: ComingUp | null;
	/** Genre names, when the source includes them. */
	genres?: string[];
	/** Position in a ranked chart (Top 10). */
	rank?: number;
	/** Short context line, e.g. "In 3 of your lists" or "Netflix". */
	note?: string;
	/** TMDB backdrop path (hero banner). */
	backdropPath?: string | null;
};

export type Provider = { id: number; name: string; logoPath: string | null };

export type UpNextItem = {
	tmdbId: number;
	title: string;
	posterPath: string | null;
	code: string;
	/** Next episode numbers, for the one-tap "watched" button. */
	season: number | null;
	episode: number | null;
	episodeTitle: string | null;
	airDate: string | null;
	isNew: boolean;
	/** When you last watched any episode of the show. */
	lastWatchedAt: string | null;
	watched: number;
	total: number;
	providers: Provider[];
};

export type HistoryEntry = {
	type: MediaType;
	tmdbId: number;
	title: string;
	/** Episode code and name, for episodes. */
	detail: string | null;
	posterPath: string | null;
	watchedAt: string;
};

export type LikedList = {
	id: number;
	name: string;
	owner: string;
	itemCount: number;
	mediatype: string | null;
	posters: string[];
};

/** Days in the "airing & releasing soon" window. */
export const SOON_DAYS = 30;
/** Releases this recent still count as news. */
export const RECENT_DAYS = 7;

const DAY_MS = 86_400_000;

/** Start of the local day, so "today" comparisons ignore the time. */
function startOfDay(d: Date): number {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** A date-only "YYYY-MM-DD" is a local day; anything else is an instant. */
function toDate(iso: string): Date {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
}

/** Whole days from today: 0 = today, 1 = tomorrow, -1 = yesterday. */
export function daysFromToday(iso: string, now = new Date()): number {
	return Math.round((startOfDay(toDate(iso)) - startOfDay(now)) / DAY_MS);
}

/** "Today", "Tomorrow", "Yesterday", "Fri 19 Dec", or "19 Dec 2027" if far off. */
export function friendlyDate(iso: string, now = new Date()): string {
	const days = daysFromToday(iso, now);
	if (days === 0) return 'Today';
	if (days === 1) return 'Tomorrow';
	if (days === -1) return 'Yesterday';
	const d = toDate(iso);
	if (Math.abs(days) < 180) {
		return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
	}
	return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** How long a new episode or season counts as "new" on Home and posters (Phase 12). */
export const FRESH_DAYS = 21;

export type Freshness = 'new-season' | 'new-episode';
/**
 * A started show that hasn't ended: in progress (aired episodes left to watch),
 * caught up (every aired episode watched, more to come), or something new since
 * you caught up. Shows that have ended aren't given a state; they're "Watched".
 */
export type ShowState = 'progress' | 'caught-up' | Freshness;

/**
 * Whether an Up Next item's next episode is already out. MDBList's Up Next also
 * lists shows whose next episode is only announced (e.g. a season airing next
 * year); those are "caught up", not "in progress".
 */
export function hasAired(item: Pick<UpNextItem, 'airDate'>, now = Date.now()): boolean {
	return !!item.airDate && Date.parse(item.airDate) <= now;
}

/**
 * "New" when your next episode aired after you last watched the show (so you were
 * caught up) and within the last FRESH_DAYS days. A first episode of a later
 * season is a new season; anything else a new episode.
 */
export function freshness(
	item: Pick<UpNextItem, 'airDate' | 'lastWatchedAt' | 'season' | 'episode'>,
	now = Date.now()
): Freshness | null {
	if (!item.airDate || !item.lastWatchedAt) return null;
	const aired = Date.parse(item.airDate);
	if (!(aired > Date.parse(item.lastWatchedAt)) || aired > now) return null;
	if (now - aired > FRESH_DAYS * 86_400_000) return null;
	return item.episode === 1 && (item.season ?? 0) > 1 ? 'new-season' : 'new-episode';
}

export const SHOW_STATE_LABEL: Record<ShowState, string> = {
	progress: 'In progress',
	'caught-up': 'Caught up',
	'new-season': 'New season',
	'new-episode': 'New episode'
};
