import { check } from '#lib/server/errors.ts';
import { getLayout } from '#lib/server/layouts.ts';
import { getLikedLists, getOwnLists } from '#lib/server/library.ts';
import { listServices } from '#lib/server/public-lists.ts';
import type { PageServerLoad } from './$types';

/** The shelf editor (customisable Discover, 0.6.0): your layout and the lists you can add. */
export const load: PageServerLoad = async () => {
	const [layout, ownLists, likedLists] = await Promise.all([
		getLayout(),
		check(getOwnLists),
		check(getLikedLists)
	]);
	return { layout, ownLists, likedLists, listServices: listServices() };
};
