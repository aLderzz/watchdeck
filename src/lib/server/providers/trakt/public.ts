/**
 * Trakt's public lists (customisable Discover, 0.6.0 step 2): search, the
 * trending and popular lists, a list from its link, and a list's titles.
 *
 * These work for every account. A Trakt account reads them with its own
 * sign-in; an MDBList account reads them with the built-in Trakt app's client
 * ID alone (no sign-in needed for public data). Nothing here likes or saves a
 * list on anyone's account, so free Trakt accounts' list limits don't apply.
 *
 * Like the providers, these don't cache: server/public-lists.ts does.
 */
import type { LibraryItem } from '#lib/library.ts';
import type { PublicList } from '#lib/shelves.ts';
import { ApiError } from '../../errors';
import { SERVICE } from './auth';
import { get, getAll } from './client';
import { rowsToItems, type TList, type TListRow } from './convert';
import { withPosters } from './index';

type TPublicList = TList & {
	description?: string | null;
	privacy?: string;
	likes?: number;
	user?: { username?: string; private?: boolean; ids?: { slug?: string } };
};

function toPublicList(l: TPublicList): PublicList {
	return {
		service: 'trakt',
		id: l.ids.trakt,
		name: l.name,
		owner: l.user?.username ?? '',
		itemCount: l.item_count ?? 0,
		likes: l.likes ?? 0,
		description: (l.description ?? '').slice(0, 300)
	};
}

/** Only lists anyone can open (search and the charts should only return these anyway). */
const isPublic = (l: TPublicList | undefined): l is TPublicList =>
	!!l?.ids?.trakt && (l.privacy === undefined || l.privacy === 'public');

/** Lists whose name or description match. */
export async function searchLists(query: string): Promise<PublicList[]> {
	const { data } = await get<{ list?: TPublicList }[]>(
		'/search/list',
		{ query, limit: '30' },
		true
	);
	return data.flatMap((r) => (isPublic(r.list) ? [toPublicList(r.list)] : []));
}

/** Lists with the most likes and comments lately ("trending") or ever ("popular"). */
export async function chartLists(kind: 'trending' | 'popular'): Promise<PublicList[]> {
	const { data } = await get<{ list?: TPublicList }[]>(`/lists/${kind}`, { limit: '30' }, true);
	return data.flatMap((r) => (isPublic(r.list) ? [toPublicList(r.list)] : []));
}

/** One list, by its Trakt id, or by its owner and slug (from a trakt.tv link). */
export async function getList(ref: { id: number } | { user: string; slug: string }) {
	const path =
		'id' in ref
			? `/lists/${ref.id}`
			: `/users/${encodeURIComponent(ref.user)}/lists/${encodeURIComponent(ref.slug)}`;
	const { data } = await get<TPublicList>(path, {}, true);
	if (!isPublic(data)) throw new ApiError(SERVICE, 'http', 'That Trakt list is private.');
	return toPublicList(data);
}

/** A list's films and shows (up to 1,000), with posters from TMDB. */
export async function listItems(id: number): Promise<LibraryItem[]> {
	const rows = await getAll<TListRow>(
		`/lists/${id}/items/movie,show`,
		{ extended: 'full' },
		10,
		true
	);
	return withPosters(rowsToItems(rows));
}
