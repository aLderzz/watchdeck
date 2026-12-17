/**
 * Public lists for Discover shelves (customisable Discover, 0.6.0 step 2).
 *
 * Which services you can find lists on (decided 17 December 2026):
 * - Trakt, for every account: Trakt accounts with their own sign-in, MDBList
 *   accounts with the built-in Trakt app's ID (public data needs no sign-in).
 * - MDBList, for MDBList accounts only: MDBList always needs an API key, and
 *   Trakt accounts don't have one.
 *
 * Public lists are the same for everyone, so the caches here are shared
 * between accounts (no `userPrefix()`): one person's search warms it for all.
 */
import type { LibraryItem } from '#lib/library.ts';
import type { ListService, PublicList } from '#lib/shelves.ts';
import { cached, HOUR, MINUTE } from './cache';
import { ApiError } from './errors';
import { LIST_TTL } from './library';
import * as mdblist from './providers/mdblist/public';
import { builtInClientId } from './providers/trakt/auth';
import * as trakt from './providers/trakt/public';
import { viewer } from './session';

/** The services whose public lists this account can use, best first. */
export function listServices(): ListService[] {
	const kind = viewer().cred.kind;
	if (kind === 'trakt') return ['trakt'];
	return builtInClientId() ? ['mdblist', 'trakt'] : ['mdblist'];
}

function assertAvailable(service: ListService) {
	if (listServices().includes(service)) return;
	throw new ApiError(
		service === 'trakt' ? 'Trakt' : 'MDBList',
		'unauthorized',
		service === 'mdblist'
			? 'MDBList lists need an MDBList account.'
			: 'Trakt lists need the built-in Trakt app, which this copy of Watchdeck was built without.'
	);
}

export type ListShelf = { title: string; lists: PublicList[] };

/** What to show before you search: Trakt's trending and popular lists, or MDBList's top lists. */
export function browseLists(service: ListService): Promise<ListShelf[]> {
	assertAvailable(service);
	return cached(`public-lists:${service}:browse`, 12 * HOUR, async () =>
		service === 'trakt'
			? [
					{ title: 'Trending lists', lists: await trakt.chartLists('trending') },
					{ title: 'Popular lists', lists: await trakt.chartLists('popular') }
				]
			: [{ title: 'Top lists', lists: await mdblist.topLists() }]
	);
}

export function searchLists(service: ListService, query: string): Promise<PublicList[]> {
	assertAvailable(service);
	const q = query.trim().toLowerCase();
	return cached(`public-lists:${service}:search:${q}`, 30 * MINUTE, () =>
		service === 'trakt' ? trakt.searchLists(q) : mdblist.searchLists(q)
	);
}

/**
 * Read a pasted link: trakt.tv/users/<user>/lists/<slug>, trakt.tv/lists/<id>
 * (app.trakt.tv too), or mdblist.com/lists/<user>/<slug>. Null if it isn't one.
 */
export function parseListLink(
	text: string
): { service: ListService; ref: { id: number } | { user: string; slug: string } } | null {
	let url: URL;
	try {
		url = new URL(text.trim().replace(/^(?!https?:\/\/)/, 'https://'));
	} catch {
		return null;
	}
	const host = url.hostname.replace(/^(www|app)\./, '');
	const parts = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
	if (host === 'trakt.tv') {
		if (parts[0] === 'users' && parts[2] === 'lists' && parts[1] && parts[3]) {
			return /^\d+$/.test(parts[3])
				? { service: 'trakt', ref: { id: Number(parts[3]) } }
				: { service: 'trakt', ref: { user: parts[1], slug: parts[3] } };
		}
		if (parts[0] === 'lists' && /^\d+$/.test(parts[1] ?? '')) {
			return { service: 'trakt', ref: { id: Number(parts[1]) } };
		}
	}
	if (host === 'mdblist.com' && parts[0] === 'lists' && parts[1] && parts[2]) {
		return { service: 'mdblist', ref: { user: parts[1], slug: parts[2] } };
	}
	return null;
}

/** The list a pasted link points at. */
export async function listFromLink(text: string): Promise<PublicList> {
	const link = parseListLink(text);
	if (!link) {
		throw new ApiError('Watchdeck', 'http', 'That isn’t a trakt.tv or mdblist.com list link.');
	}
	assertAvailable(link.service);
	const key = 'id' in link.ref ? link.ref.id : `${link.ref.user}/${link.ref.slug}`;
	return cached(`public-lists:${link.service}:link:${key}`, HOUR, () =>
		link.service === 'trakt' ? trakt.getList(link.ref) : mdblist.getList(link.ref)
	);
}

/** A public list's titles, for its shelf on Discover (cached 6 hours). */
export function publicListItems(service: ListService, id: number): Promise<LibraryItem[]> {
	assertAvailable(service);
	return cached(`public-lists:${service}:items:${id}`, LIST_TTL, () =>
		service === 'trakt' ? trakt.listItems(id) : mdblist.listItems(id)
	);
}
