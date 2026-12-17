/**
 * MDBList's public lists (customisable Discover, 0.6.0 step 2): search, the
 * top lists, a list from its link, and a list's titles.
 *
 * MDBList answers only with an API key, so these work for MDBList accounts
 * only. Like the providers, these don't cache: server/public-lists.ts does.
 */
import type { LibraryItem } from '#lib/library.ts';
import type { PublicList } from '#lib/shelves.ts';
import { ApiError } from '../../errors';
import { get, SERVICE } from './client';
import { itemsOf, LIST_PARAMS, toLibraryItems } from './convert';

type RawList = {
	id: number;
	name: string;
	user_name?: string;
	items?: number;
	likes?: number | null;
	description?: string | null;
	private?: boolean;
};

function toPublicList(l: RawList): PublicList {
	return {
		service: 'mdblist',
		id: l.id,
		name: l.name,
		owner: l.user_name ?? '',
		itemCount: l.items ?? 0,
		likes: l.likes ?? 0,
		description: (l.description ?? '').slice(0, 300)
	};
}

/** MDBList answers some list calls with a bare array and others with `{ lists }`. */
function listsOf(data: unknown): RawList[] {
	const rows = Array.isArray(data) ? data : ((data as { lists?: unknown[] } | null)?.lists ?? []);
	return (rows as RawList[]).filter((l) => typeof l?.id === 'number' && !l.private);
}

/** Public lists whose name matches. */
export async function searchLists(query: string): Promise<PublicList[]> {
	const { data } = await get<unknown>('/lists/search', { query, limit: '30' });
	return listsOf(data).slice(0, 30).map(toPublicList);
}

/** MDBList's most-liked public lists. */
export async function topLists(): Promise<PublicList[]> {
	const { data } = await get<unknown>('/lists/top', { limit: '30' });
	return listsOf(data).slice(0, 30).map(toPublicList);
}

/** One list, by its id, or by its owner and slug (from an mdblist.com link). */
export async function getList(ref: { id: number } | { user: string; slug: string }) {
	const path =
		'id' in ref
			? `/lists/${ref.id}`
			: `/lists/${encodeURIComponent(ref.user)}/${encodeURIComponent(ref.slug)}`;
	const { data } = await get<unknown>(path);
	// An array of one for owner/slug; a single object or an array for an id.
	const list = listsOf(Array.isArray(data) ? data : [data]).at(0);
	if (!list) throw new ApiError(SERVICE, 'http', 'MDBList has no public list at that link.');
	return toPublicList(list);
}

/** A list's films and shows (up to 1,000). */
export async function listItems(id: number): Promise<LibraryItem[]> {
	const { data } = await get<unknown>(`/lists/${id}/items`, LIST_PARAMS);
	return toLibraryItems(itemsOf(data));
}
