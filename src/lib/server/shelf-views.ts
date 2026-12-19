/**
 * Turns a layout's shelves into what a page draws (customisable Discover,
 * 0.6.0). Moved here from Discover's page load in 0.10.0, so Home can show
 * the same shelves.
 *
 * Only what the shelves need is fetched, and every shelf is independent: one
 * failing (or hitting MDBList's limit) shows a note on just that shelf.
 * Home's own sections (`kind: 'home'`) are skipped: Home draws those itself.
 */
import type { LibraryItem } from '#lib/library.ts';
import {
	defaultTitle,
	LIST_SERVICE_NAMES,
	type FilterSource,
	type ShelfConfig,
	type ShelfMedia
} from '#lib/shelves.ts';
import {
	anticipatedForYou,
	getListShelves,
	getMostWatched,
	getFilterShelf,
	getServiceCharts,
	getTaste,
	getTrending,
	topPicks,
	type ServiceChart
} from './discover';
import { check } from './errors';
import { getListItems, getWatchedIds, getWatchlist } from './library';
import { publicListItems } from './public-lists';

const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

/** What a page needs to draw one shelf (customisable Discover, 0.6.0). */
export type ShelfView = {
	id: string;
	title: string;
	/** True when you renamed the shelf (the streaming charts keep your name). */
	named: boolean;
	subtitle: string;
	ranked: boolean;
	media: ShelfMedia;
	hideWatched: boolean;
	hideWatchlisted: boolean;
	limit: number;
	/** Why this shelf couldn't load, if it couldn't. */
	error?: string;
} & (
	| { kind: 'items'; items: LibraryItem[] }
	/** A chart: films and shows ranked separately. */
	| { kind: 'pair'; movies: LibraryItem[]; shows: LibraryItem[] }
	/** The streaming charts, with a button per service. */
	| { kind: 'services'; charts: ServiceChart[] }
);

export type ShelfViews = {
	views: ShelfView[];
	/** Your top picks (Discover's banner is built from them). */
	picks: LibraryItem[];
	/** "movie-123" keys, for the watched ticks and Hide watched. */
	watched: string[];
	watchlist: string[];
};

/**
 * Load every shelf in `all` (Home's own sections are left out). `withPicks`
 * loads your taste even without a Top picks shelf, for Discover's banner.
 */
export async function loadShelfViews(all: ShelfConfig[], withPicks = false): Promise<ShelfViews> {
	const shelves = all.filter((s) => s.source.kind !== 'home');
	const has = (kind: ShelfConfig['source']['kind']) => shelves.some((s) => s.source.kind === kind);
	const skip = <T>(): Promise<Result<T>> =>
		Promise.resolve({ ok: false, message: 'Not in this layout.' });
	// Taste (your genres and favourite people) costs nothing once cached, but
	// on Home it isn't needed unless a shelf is built from it.
	const needTaste = withPicks || has('top-picks') || has('anticipated');
	const listIds = [
		...new Set(shelves.flatMap((s) => (s.source.kind === 'list' ? [s.source.id] : [])))
	];
	const publicIds = [
		...new Set(
			shelves.flatMap((s) =>
				s.source.kind === 'public-list' ? [`${s.source.service}:${s.source.id}`] : []
			)
		)
	];
	const [
		taste,
		likedShelves,
		charts,
		trending,
		mostWatched,
		watchedIds,
		watchlist,
		lists,
		publicLists
	] = await Promise.all([
		needTaste ? check(getTaste) : skip<Awaited<ReturnType<typeof getTaste>>>(),
		needTaste ? check(getListShelves) : skip<Awaited<ReturnType<typeof getListShelves>>>(),
		has('services') || has('service') ? check(getServiceCharts) : skip<ServiceChart[]>(),
		has('trending') ? check(getTrending) : skip<Awaited<ReturnType<typeof getTrending>>>(),
		has('most-watched')
			? check(getMostWatched)
			: skip<Awaited<ReturnType<typeof getMostWatched>>>(),
		check(getWatchedIds),
		check(getWatchlist),
		Promise.all(listIds.map(async (id) => [id, await check(() => getListItems(id))] as const)),
		Promise.all(
			publicIds.map(async (key) => {
				const [service, id] = key.split(':') as ['trakt' | 'mdblist', string];
				return [key, await check(() => publicListItems(service, Number(id)))] as const;
			})
		)
	]);

	const watched = new Set<string>(
		watchedIds.ok
			? [
					...[...watchedIds.data.movies].map((id) => `movie-${id}`),
					...[...watchedIds.data.shows].map((id) => `show-${id}`)
				]
			: []
	);
	const onWatchlist = new Set<string>(watchlist.ok ? watchlist.data.map(k) : []);
	const exclude = new Set([...watched, ...onWatchlist]);

	// Rows built from your taste (TMDB, cached on disk).
	const t = taste.ok ? taste.data : null;
	const picks = t ? topPicks(t, likedShelves.ok ? likedShelves.data : [], exclude) : [];
	const anticipated =
		t && has('anticipated')
			? await check(() => anticipatedForYou(t, watched))
			: (taste as Result<LibraryItem[]>);
	const listItems = new Map(lists);
	// Filter shelves cost only TMDB calls (no daily cap), one set per shelf.
	const filtered = new Map(
		await Promise.all(
			shelves.flatMap((s) =>
				s.source.kind === 'filter'
					? [
							(async () => {
								const f = s.source as FilterSource;
								return [s.id, await check(() => getFilterShelf(f, s.media))] as const;
							})()
						]
					: []
			)
		)
	);
	const publicItems = new Map(publicLists);

	const view = (shelf: ShelfConfig): ShelfView => {
		const base = {
			id: shelf.id,
			title: shelf.title ?? defaultTitle(shelf.source, shelf.media),
			named: shelf.title !== null,
			subtitle: '',
			ranked: false,
			media: shelf.media,
			hideWatched: shelf.hideWatched,
			hideWatchlisted: shelf.hideWatchlisted,
			limit: shelf.limit
		};
		const items = (r: Result<LibraryItem[]> | undefined, subtitle: string): ShelfView =>
			r?.ok
				? { ...base, subtitle, kind: 'items', items: r.data }
				: { ...base, subtitle, kind: 'items', items: [], error: r?.message };
		const pair = (r: Result<{ movies: LibraryItem[]; shows: LibraryItem[] }>, subtitle: string) =>
			({
				...base,
				subtitle,
				ranked: shelf.source.kind === 'most-watched',
				kind: 'pair',
				...(r.ok ? r.data : { movies: [], shows: [], error: r.message })
			}) satisfies ShelfView;

		const s = shelf.source;
		switch (s.kind) {
			case 'home':
				// Left out above; here only so every kind is handled.
				return items(undefined, '');
			case 'top-picks':
				return items(
					t ? { ok: true, data: picks } : (taste as Result<LibraryItem[]>),
					'From what you watch, the lists you like, and your favourite genres'
				);
			case 'anticipated':
				return items(
					anticipated,
					"Unreleased films and new shows, ranked by hype, your taste and the makers' track record"
				);
			case 'trending':
				return pair(trending, "What everyone's watching right now");
			case 'most-watched':
				return pair(mostWatched, 'The most-watched titles this week');
			case 'services':
				return charts.ok
					? { ...base, ranked: true, kind: 'services', charts: charts.data }
					: { ...base, kind: 'services', charts: [], error: charts.message };
			case 'service': {
				const chart = charts.ok ? charts.data.find((c) => c.code === s.service) : undefined;
				if (!chart) {
					return {
						...base,
						kind: 'pair',
						movies: [],
						shows: [],
						error: charts.ok ? 'No chart today.' : charts.message
					};
				}
				const top10 = chart.kind === 'top10';
				return {
					...base,
					title: shelf.title ?? `${top10 ? 'Top 10' : 'Popular'} on ${chart.name}`,
					subtitle: top10 ? 'This week in the UK' : 'Most popular right now',
					ranked: true,
					kind: 'pair',
					movies: chart.movies,
					shows: chart.shows
				};
			}
			case 'list':
				return items(listItems.get(s.id), s.owner ? `List by ${s.owner}` : '');
			case 'filter':
				return items(filtered.get(shelf.id), 'From TMDB');
			case 'public-list':
				return items(
					publicItems.get(`${s.service}:${s.id}`),
					`${LIST_SERVICE_NAMES[s.service]} list${s.owner ? ` by ${s.owner}` : ''}`
				);
		}
	};

	return {
		views: shelves.map(view),
		picks,
		watched: [...watched],
		watchlist: [...onWatchlist]
	};
}
