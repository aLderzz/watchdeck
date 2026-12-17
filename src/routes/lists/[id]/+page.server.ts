import { error } from '@sveltejs/kit';
import { ApiError, check } from '#lib/server/errors.ts';
import { getLikedLists, getListInfo, getListItems, getWatchedIds } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) error(404, 'Not found');

	try {
		const [info, items, watched, liked] = await Promise.all([
			getListInfo(id),
			getListItems(id),
			check(async () => {
				const ids = await getWatchedIds();
				return { movies: [...ids.movies], shows: [...ids.shows] };
			}),
			check(async () => (await getLikedLists()).some((l) => l.id === id))
		]);
		return {
			info,
			items,
			watched: watched.ok ? watched.data : null,
			liked: liked.ok ? liked.data : null
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) error(404, 'List not found');
		if (err instanceof ApiError) error(502, err.message);
		throw err;
	}
};
