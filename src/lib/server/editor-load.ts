/**
 * What the shelf editor needs (customisable Discover, 0.6.0; shared with Home
 * in 0.10.0): the layout and the lists you can add.
 */
import type { LayoutPage } from '#lib/shelves.ts';
import { check } from './errors';
import { getLayout } from './layouts';
import { getLikedLists, getOwnLists } from './library';
import { listServices } from './public-lists';

export async function loadEditor(page: LayoutPage) {
	const [layout, ownLists, likedLists] = await Promise.all([
		getLayout(page),
		check(getOwnLists),
		check(getLikedLists)
	]);
	return { layout, ownLists, likedLists, listServices: listServices() };
}
