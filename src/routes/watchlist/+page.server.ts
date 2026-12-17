import { check } from '#lib/server/errors.ts';
import { getWatchedIds, getWatchlistWithUpcoming } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [items, watched] = await Promise.all([
		check(getWatchlistWithUpcoming),
		check(async () => {
			const ids = await getWatchedIds();
			return { movies: [...ids.movies], shows: [...ids.shows] };
		})
	]);
	return {
		items,
		watched: watched.ok ? watched.data : null
	};
};
