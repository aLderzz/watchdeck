/**
 * The Home page's extras (Home redesign, 0.8.0): artwork for the Up next card
 * and the Continue row, watchlist films to start, tonight's pick and the
 * week's count.
 *
 * Almost all of it is TMDB (free, cached for a day or more). The only
 * tracking-provider calls are ones other pages already cache (watchlist,
 * watched ids, history, taste), so Home costs no extra MDBList requests once
 * those are warm. Every part is optional: if one fails, its section is just
 * left out.
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import {
	TO_WATCH_COUNT,
	type HomeExtras,
	type TonightPick,
	type ToWatch,
	type WeekCount
} from '#lib/home.ts';
import type { LibraryItem, UpNextItem } from '#lib/library.ts';
import { genreAffinity, getTaste, type Taste } from './discover';
import { getHistory, getWatchedIds, getWatchlist } from './library';
import type { WatchedIds } from './providers';
import { getEpisodeDetails, getFacts, getTitle } from './tmdb';

/** How many suggestions "Pick for tonight" cycles through with Shuffle. */
const PICK_COUNT = 8;
/**
 * Watchlist titles looked at for the pick, most recently added first. Each
 * needs its genres from TMDB once (kept on disk for a fortnight), so a huge
 * watchlist doesn't cost hundreds of calls on the first visit.
 */
const PICK_POOL = 60;

const DAY_MS = 86_400_000;

const settle = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

/**
 * Not known to be coming later. A first pass on the watchlist's own date: the
 * watchlist often has no date for a title that isn't out yet, so `isOut` then
 * checks TMDB's date before anything is shown (0.9.6 fix: Pick for tonight
 * suggested a show that hadn't aired).
 */
const notFuture = (i: LibraryItem, today: string) => !i.releaseDate || i.releaseDate <= today;

/** Out by today by TMDB's date (film release or first air date). No date: not out. */
const isOut = (date: string | null | undefined, today: string) => !!date && date <= today;

/** Look at a few more than we show, since some turn out not to be out yet. */
const SPARE = 2;

const newestAdded = (a: LibraryItem, b: LibraryItem) =>
	Date.parse(b.addedAt ?? '0') - Date.parse(a.addedAt ?? '0');

/** Show backdrops for the Up next card and Continue row (one cached TMDB call each). */
async function backdrops(shows: UpNextItem[]): Promise<Record<number, string | null>> {
	const pairs = await Promise.all(
		shows.map(async (s) => {
			const t = await settle(getTitle('show', s.tmdbId), null);
			return [s.tmdbId, t?.backdropPath ?? null] as const;
		})
	);
	return Object.fromEntries(pairs);
}

/**
 * Wide artwork for the Coming up rows. Usually shows in Up next or Continue
 * too, whose pages are already cached; TMDB only, never your tracker.
 */
async function wideArtwork(events: CalendarEvent[]): Promise<Record<string, string | null>> {
	const titles = new Map(events.map((e) => [`${e.type}-${e.tmdbId}`, e]));
	const pairs = await Promise.all(
		[...titles].map(async ([key, e]) => {
			const t = await settle(getTitle(e.type, e.tmdbId), null);
			return [key, t?.backdropPath ?? null] as const;
		})
	);
	return Object.fromEntries(pairs);
}

/** The next episode's still for the Up next card. */
async function heroStill(hero: UpNextItem | undefined): Promise<string | null> {
	if (!hero || hero.season === null || hero.episode === null) return null;
	const ep = await settle(getEpisodeDetails(hero.tmdbId, hero.season, hero.episode), null);
	return ep?.stillPath ?? null;
}

/** Up to `count` watchlist titles that are out and not yet watched, newest added first. */
async function readyToWatch(
	watchlist: LibraryItem[],
	watched: WatchedIds | null,
	today: string,
	count: number
): Promise<ToWatch[]> {
	const titles = watchlist
		.filter(
			(i) =>
				notFuture(i, today) &&
				!(i.type === 'movie' ? watched?.movies : watched?.shows)?.has(i.tmdbId)
		)
		.toSorted(newestAdded)
		.slice(0, count * SPARE);
	const shown = await Promise.all(
		titles.map(async (f) => {
			// getTitle is cached a day and shaped for your region, so this is the
			// same "Where to watch" the film's page shows.
			const t = await settle(getTitle(f.type, f.tmdbId), null);
			if (!isOut(t?.releaseDate ?? f.releaseDate, today)) return null;
			return {
				type: f.type,
				tmdbId: f.tmdbId,
				title: f.title,
				year: f.year,
				posterPath: f.posterPath ?? t?.posterPath ?? null,
				streamingOn: t?.streaming.flatrate[0]?.name ?? null
			};
		})
	);
	return shown.filter((f) => f !== null).slice(0, count);
}

function runtimeText(minutes: number | null): string | null {
	if (!minutes) return null;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}

/** "Fits your taste for Drama and Thriller." from the genres you watch most. */
function whyText(taste: Taste | null, genres: string[], addedAt: string | null): string {
	const liked = genres
		.map((g) => ({ g, v: taste ? genreAffinity(taste, [g]) : 0 }))
		.filter((x) => x.v >= 0.3)
		.sort((a, b) => b.v - a.v)
		.slice(0, 2)
		.map((x) => x.g);
	if (liked.length) return `Fits your taste for ${liked.join(' and ')}.`;
	if (addedAt) {
		const added = new Date(addedAt).toLocaleDateString('en-GB', {
			month: 'long',
			year: 'numeric'
		});
		return `On your watchlist since ${added}.`;
	}
	return 'From your watchlist.';
}

/**
 * Tonight's pick: unwatched, released titles from your watchlist, ranked by how
 * well their genres match what you watch (Discover's taste) plus their score.
 * A few go to the page so Shuffle can show another without a reload.
 */
async function tonightPicks(
	watchlist: LibraryItem[],
	watched: WatchedIds | null,
	taste: Taste | null,
	today: string
): Promise<TonightPick[]> {
	const pool = watchlist
		.filter(
			(i) =>
				notFuture(i, today) &&
				!(i.type === 'movie' ? watched?.movies : watched?.shows)?.has(i.tmdbId)
		)
		.toSorted(newestAdded)
		.slice(0, PICK_POOL);
	const withGenres = await Promise.all(
		pool.map(async (i) => {
			if (i.genres?.length) return { item: i, genres: i.genres };
			const facts = await settle(getFacts(i.type, i.tmdbId), null);
			return { item: i, genres: facts?.genres ?? [] };
		})
	);
	const ranked = withGenres
		.map((x) => ({
			...x,
			points: (taste ? genreAffinity(taste, x.genres) : 0) * 60 + (x.item.score ?? 60) * 0.4
		}))
		.sort((a, b) => b.points - a.points)
		.slice(0, PICK_COUNT * SPARE);

	const picks = await Promise.all(
		ranked.map(async ({ item, genres }) => {
			const t = await settle(getTitle(item.type, item.tmdbId), null);
			if (!isOut(t?.releaseDate ?? item.releaseDate, today)) return null;
			const meta = [
				item.type === 'movie' ? 'Film' : 'Show',
				item.year ? String(item.year) : null,
				item.type === 'movie' ? runtimeText(t?.runtime ?? null) : t?.showInfo?.split(' · ')[0],
				genres.slice(0, 2).join(', ') || null
			]
				.filter(Boolean)
				.join(' · ');
			const where = t?.streaming.flatrate[0]?.name;
			const why = whyText(taste, genres, item.addedAt);
			return {
				type: item.type,
				tmdbId: item.tmdbId,
				title: item.title,
				year: item.year,
				posterPath: item.posterPath ?? t?.posterPath ?? null,
				meta,
				why: where ? `${why} On ${where}.` : why
			};
		})
	);
	return picks.filter((p) => p !== null).slice(0, PICK_COUNT);
}

/** Episodes and films you watched in the last 7 days. */
async function weekCount(): Promise<WeekCount | null> {
	const history = await settle(getHistory(), null);
	if (!history) return null;
	const since = Date.now() - 7 * DAY_MS;
	const recent = history.filter((h) => Date.parse(h.watchedAt) >= since);
	return {
		episodes: recent.filter((h) => h.type === 'show').length,
		films: recent.filter((h) => h.type === 'movie').length
	};
}

/**
 * Which parts Home's layout shows (customisable Home, 0.10.0), so nothing
 * is fetched for a section you've removed.
 */
export type ExtrasWanted = {
	/** The Up next card is on Home (it gets the episode still). */
	upNext: boolean;
	/** How many films "Start a film" shows; 0 when it's not on Home. */
	films: number;
	tonight: boolean;
	/** Your watchlist's titles to play. */
	toWatch: boolean;
	/** The dates Coming up shows. */
	comingUp: CalendarEvent[];
};

/**
 * Everything extra for Home. `shows` is Up Next in Home's order (homeOrder),
 * cut to what Home shows; `today` is the local "YYYY-MM-DD".
 */
export async function getHomeExtras(
	shows: UpNextItem[],
	today: string,
	hideSpoilers: boolean,
	wanted: ExtrasWanted
): Promise<HomeExtras> {
	const [watchlist, watched, taste] = await Promise.all([
		settle(getWatchlist(), null),
		settle(getWatchedIds(), null),
		settle(getTaste(), null)
	]);
	const list: LibraryItem[] = watchlist ?? [];
	const [art, wide, still, toWatch, films, picks, week] = await Promise.all([
		backdrops(shows),
		wideArtwork(wanted.comingUp),
		// Hide spoilers (0.7.0): an unwatched episode's still can give things away,
		// so the card falls back to the show's backdrop.
		hideSpoilers || !wanted.upNext ? Promise.resolve(null) : heroStill(shows[0]),
		wanted.toWatch && watchlist
			? readyToWatch(list, watched, today, TO_WATCH_COUNT)
			: Promise.resolve(null),
		wanted.films
			? readyToWatch(
					list.filter((i) => i.type === 'movie'),
					watched,
					today,
					wanted.films
				)
			: Promise.resolve([]),
		wanted.tonight ? tonightPicks(list, watched, taste, today) : Promise.resolve([]),
		weekCount()
	]);
	return {
		backdrops: art,
		wide,
		heroStill: still,
		toWatch,
		watchlistEmpty: list.length === 0,
		films,
		picks,
		week
	};
}
