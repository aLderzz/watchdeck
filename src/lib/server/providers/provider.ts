/**
 * A tracking provider: the service that holds someone's watch history,
 * watchlist and lists (Trakt integration, session 1).
 *
 * Today the only provider is MDBList. Trakt will be a second one, and each
 * account uses exactly one of them (no syncing between the two).
 *
 * Why an interface: the rest of the server (library.ts, edit.ts, calendar.ts,
 * discover.ts…) shouldn't care which service answers. It asks a provider for
 * data already in Watchdeck's own shapes (`LibraryItem`, `UpNextItem`…) and
 * keeps the caching and the app logic (show states, "coming up" banners,
 * recommendations) in one place for every provider. Each provider only knows
 * how to talk to its own API and translate the answers.
 *
 * Methods don't cache: the callers do, with per-user keys (see library.ts).
 * Every method runs inside a request, so `viewer()` says whose account it is.
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import type { EditAction } from '#lib/edit.ts';
import type { ComingUp, HistoryEntry, LibraryItem, LikedList, UpNextItem } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import type { TitleRatings } from '#lib/ratings.ts';

export type Play = { playId: number; watchedAt: string };

export type WatchedTitle = { type: MediaType; tmdbId: number; title: string; lastWatched: string };

export type WatchedIds = {
	movies: Set<number>;
	shows: Set<number>;
	/** Started but not finished: unwatched episodes have aired, or you're waiting on more. */
	showsInProgress: Set<number>;
};

/** Public charts for Discover. */
export type ChartKind = 'trending' | 'most-watched' | 'anticipated';

/** One line of the account card on /status. */
export type StatusRow = {
	label: string;
	value: string | null;
	/** An ISO time the page formats in the viewer's own time zone. */
	time?: boolean;
};

export type AccountStatus = { rows: StatusRow[] };

/** Requests sent on one day (UTC), from Watchdeck's own count (0.9.7). */
export type DayUsage = {
	total: number;
	/** Of those, sent in the background (Discover's warm-up) rather than for a page. */
	background: number;
	/** Keyed by cause id; `usageCauses` names them. */
	byCause: Record<string, number>;
	/** Requests per UTC hour, 24 entries. */
	byHour: number[];
	/**
	 * The service's own counter at our latest request, with our count at that
	 * same moment, so "used elsewhere" compares like with like.
	 */
	lastSeen?: {
		limit: number;
		remaining: number;
		ours: number;
		at: string;
		resetsAt: string | null;
	};
};

/** One account's request usage for Settings › Status (0.9.7). */
export type UsageReport = {
	today: DayUsage & { day: string };
	/** Display names of the causes, in the order to list them. */
	causes: { id: string; label: string }[];
	/** Requests the service counted that didn't come from this copy of Watchdeck. */
	elsewhere: number | null;
	/** Earlier days, newest first (up to 6). */
	days: { day: string; total: number; elsewhere: number | null }[];
};

/** The service's daily request allowance, as last reported (0.9.7). */
export type RequestBudget = { limit: number; remaining: number; resetsAt: string | null };

/**
 * When each part of your account last changed, as the service reports it
 * (ISO times; null if it never has or the service doesn't say). One cheap
 * request tells the change check (freshness.ts, 0.9.0) which caches to
 * refetch, instead of refetching everything on a timer.
 */
export type Activities = {
	/** Films or episodes watched or unwatched. */
	watched: string | null;
	watchlist: string | null;
	dropped: string | null;
	/** Your own lists, or lists shared with you. */
	lists: string | null;
	/** Lists you've liked or unliked, or whose items changed. */
	liked: string | null;
};

/** The latest of some ISO times (ignoring missing ones), or null. */
export function latest(...times: (string | null | undefined)[]): string | null {
	let best: string | null = null;
	for (const t of times) if (t && (!best || Date.parse(t) > Date.parse(best))) best = t;
	return best;
}

export interface TrackingProvider {
	/** Shown to people, e.g. in error messages and on /status. */
	readonly name: string;

	/**
	 * Some services update history and Up Next in the background after an
	 * edit. Edits drop the affected caches straight away and again after each
	 * of these delays (ms), so a refetch that was too early gets corrected.
	 */
	readonly settleDelays: readonly number[];

	/** When each part of the account last changed (one request). */
	lastActivities(): Promise<Activities>;

	// Library -------------------------------------------------------------

	/** The whole watchlist, newest first. */
	watchlist(): Promise<LibraryItem[]>;
	/** Next future episode for followed or watchlisted shows, keyed by TMDB id. */
	upcomingEpisodes(): Promise<Map<number, ComingUp>>;
	/** Shows you're partway through, with their next episode. */
	upNext(): Promise<UpNextItem[]>;
	/** Recently watched films and episodes, newest first. `posterPath` may be null for shows. */
	history(): Promise<HistoryEntry[]>;
	watchedIds(): Promise<WatchedIds>;
	/** Every film and show you've watched, most recent first. */
	watchedTitles(): Promise<WatchedTitle[]>;
	/** Every recorded play of a film, newest first. */
	moviePlays(tmdbId: number): Promise<Play[]>;
	/** Watched episodes of a show as "season:episode" keys (TMDB numbering). */
	showProgress(
		tmdbId: number,
		episodes: { id: number; season: number; number: number }[]
	): Promise<string[]>;
	/** TMDB ids of shows you've dropped. */
	droppedIds(): Promise<Set<number>>;

	// Lists -----------------------------------------------------------------

	/** Lists by other people that you've liked, most recent first. */
	likedLists(): Promise<LikedList[]>;
	/** Your own lists (customisable Discover, 0.6.0). */
	ownLists(): Promise<LikedList[]>;
	listInfo(id: number): Promise<LikedList>;
	listItems(id: number): Promise<LibraryItem[]>;

	// Calendar and Discover -------------------------------------------------

	/** Episodes, premieres and home releases between two days (inclusive). */
	calendar(start: string, end: string): Promise<CalendarEvent[]>;
	chart(kind: ChartKind, type: MediaType, limit: number): Promise<LibraryItem[]>;
	/**
	 * This week's Top 10 on one streaming service (JustWatch provider code),
	 * or null if this provider has no such charts.
	 */
	streamingTop10(service: string, type: MediaType): Promise<LibraryItem[] | null>;

	// Titles and account ----------------------------------------------------

	ratings(type: MediaType, tmdbId: number): Promise<TitleRatings>;
	status(): Promise<AccountStatus>;
	/**
	 * Requests Watchdeck sent today, by cause (Settings › Status, 0.9.7). Only
	 * for services with a daily cap (MDBList); Trakt has none.
	 */
	usage?(): Promise<UsageReport>;
	/** What's left of today's allowance, from the latest answer (no request). */
	budget?(): RequestBudget | null;

	/** Apply one edit. The caller drops the affected caches afterwards. */
	edit(change: EditAction): Promise<void>;
}
