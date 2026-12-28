import { check } from '#lib/server/errors.ts';
import { getWatchedIds } from '#lib/server/library.ts';
import { search } from '#lib/server/tmdb.ts';
import type { PageServerLoad } from './$types';

const KINDS = ['all', 'movie', 'show'] as const;
type Kind = (typeof KINDS)[number];

export const load: PageServerLoad = async ({ url }) => {
	const query = url.searchParams.get('q')?.trim() ?? '';
	const param = url.searchParams.get('type');
	const kind: Kind = KINDS.includes(param as Kind) ? (param as Kind) : 'all';

	if (!query) return { query, kind, results: null, watched: [] };

	// Marks are optional: if MDBList is unavailable the results still show.
	const [results, marks] = await Promise.all([
		check(() => search(query, kind)),
		check(async () => {
			const watched = await getWatchedIds();
			return {
				watched: [
					...[...watched.movies].map((id) => `movie-${id}`),
					...[...watched.shows].map((id) => `show-${id}`)
				]
			};
		})
	]);
	// Not called `marks`: the layout's `marks` (for the + buttons) would be hidden by it.
	return { query, kind, results, watched: marks.ok ? marks.data.watched : [] };
};
