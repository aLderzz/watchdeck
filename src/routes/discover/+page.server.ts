import type { LibraryItem } from '#lib/library.ts';
import {
	anticipatedForYou,
	getListShelves,
	getMostWatched,
	getServiceCharts,
	getTaste,
	getTrending,
	heroItems,
	topPicks
} from '#lib/server/discover.ts';
import { check } from '#lib/server/errors.ts';
import { getWatchedIds, getWatchlist } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;

export const load: PageServerLoad = async () => {
	// Every shelf is independent: one failing (or hitting the limit) hides just that shelf.
	const [taste, listShelves, charts, trending, mostWatched, watchedIds, watchlist] =
		await Promise.all([
			check(getTaste),
			check(getListShelves),
			check(getServiceCharts),
			check(getTrending),
			check(getMostWatched),
			check(getWatchedIds),
			check(getWatchlist)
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

	const value = <T>(r: { ok: true; data: T } | { ok: false }, fallback: T) =>
		r.ok ? r.data : fallback;
	const noChart = { movies: [], shows: [] };

	// Rows built from your taste (TMDB, cached on disk).
	const t = taste.ok ? taste.data : null;
	const picks = t ? topPicks(t, value(listShelves, []), exclude) : [];
	const [anticipated, hero] = await Promise.all([
		t ? check(() => anticipatedForYou(t, watched)).then((r) => value(r, [])) : [],
		heroItems(picks.map((i) => ({ ...i, note: 'Top pick for you' })))
	]);

	return {
		hero,
		topPicks: picks,
		charts: value(charts, []),
		trending: value(trending, noChart),
		mostWatched: value(mostWatched, noChart),
		anticipated,
		watched: [...watched],
		watchlist: [...onWatchlist],
		// Surface the first failure, if any, so an empty page isn't a mystery.
		error: [taste, charts, trending].find((r) => !r.ok)
	};
};
