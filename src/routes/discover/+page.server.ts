import type { LibraryItem } from '#lib/library.ts';
import {
	anticipatedForYou,
	getListShelves,
	getMostWatched,
	getFilterShelf,
	getServiceCharts,
	getTaste,
	getTrending,
	heroItems,
	topPicks,
	type ServiceChart
} from '#lib/server/discover.ts';
import { check } from '#lib/server/errors.ts';
import { getLayout } from '#lib/server/layouts.ts';
import { getListItems, getWatchedIds, getWatchlist } from '#lib/server/library.ts';
import { publicListItems } from '#lib/server/public-lists.ts';
import { LIST_SERVICE_NAMES } from '#lib/shelves.ts';
import { noteDiscoverVisit } from '#lib/server/warm.ts';
import {
	defaultTitle,
	type FilterSource,
	type ShelfConfig,
	type ShelfMedia
} from '#lib/shelves.ts';
import type { PageServerLoad } from './$types';

const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

/** What the page needs to draw one shelf (customisable Discover, 0.6.0). */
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

export const load: PageServerLoad = async () => {
	// Tells the background warm-up that Discover is in use (0.9.7).
	void noteDiscoverVisit();
	const layout = await getLayout();
	const shelves = layout.shelves;
	const has = (kind: ShelfConfig['source']['kind']) => shelves.some((s) => s.source.kind === kind);
	const skip = <T>(): Promise<Result<T>> =>
		Promise.resolve({ ok: false, message: 'Not on Discover.' });

	// Only fetch what the layout shows. Every shelf is independent: one failing
	// (or hitting the limit) shows a note on just that shelf. Taste always loads,
	// because the banner at the top is built from your top picks.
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
		check(getTaste),
		check(getListShelves),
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
	const [anticipated, hero] = await Promise.all([
		t && has('anticipated')
			? check(() => anticipatedForYou(t, watched))
			: Promise.resolve(taste as Result<LibraryItem[]>),
		heroItems(picks.map((i) => ({ ...i, note: 'Top pick for you' })))
	]);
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
		hero,
		shelves: shelves.map(view),
		watched: [...watched],
		watchlist: [...onWatchlist]
	};
};
