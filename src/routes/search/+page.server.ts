import { check } from '#lib/server/errors.ts';
import { getWatchedIds, getWatchlist } from '#lib/server/library.ts';
import { search } from '#lib/server/tmdb.ts';
import type { PageServerLoad } from './$types';

const KINDS = ['all', 'movie', 'show'] as const;
type Kind = (typeof KINDS)[number];

export const load: PageServerLoad = async ({ url }) => {
	const query = url.searchParams.get('q')?.trim() ?? '';
	const param = url.searchParams.get('type');
	const kind: Kind = KINDS.includes(param as Kind) ? (param as Kind) : 'all';

	if (!query) return { query, kind, results: null, marks: null };

	// Marks are optional: if MDBList is unavailable the results still show.
	const [results, marks] = await Promise.all([
		check(() => search(query, kind)),
		check(async () => {
			const [watchlist, watched] = await Promise.all([getWatchlist(), getWatchedIds()]);
			return {
				watchlist: watchlist.map((i) => `${i.type}-${i.tmdbId}`),
				watched: [
					...[...watched.movies].map((id) => `movie-${id}`),
					...[...watched.shows].map((id) => `show-${id}`)
				]
			};
		})
	]);
	return { query, kind, results, marks: marks.ok ? marks.data : null };
};
