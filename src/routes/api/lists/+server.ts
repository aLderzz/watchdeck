/**
 * GET /api/lists: find public lists for a Discover shelf (customisable
 * Discover, 0.6.0 step 2). Read-only, so GET is fine.
 *
 * - `?service=trakt|mdblist`: the lists to show before you search.
 * - `?service=…&q=heist`: search.
 * - `?link=https://trakt.tv/users/…/lists/…`: the list a pasted link points at.
 */
import { json } from '@sveltejs/kit';
import { ApiError } from '#lib/server/errors.ts';
import {
	browseLists,
	listFromLink,
	listServices,
	parseListLink,
	searchLists
} from '#lib/server/public-lists.ts';
import type { ListService } from '#lib/shelves.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const link = url.searchParams.get('link')?.trim();
	const service = url.searchParams.get('service') as ListService | null;
	const q = url.searchParams.get('q')?.trim() ?? '';
	try {
		if (link) {
			if (link.length > 500) return json({ message: 'That link is too long.' }, { status: 400 });
			if (!parseListLink(link)) {
				return json(
					{ message: 'That isn’t a trakt.tv or mdblist.com list link.' },
					{ status: 400 }
				);
			}
			return json({ list: await listFromLink(link) });
		}
		if (service !== 'trakt' && service !== 'mdblist') {
			return json({ services: listServices() });
		}
		if (q) {
			if (q.length > 100)
				return json({ message: 'Search for something shorter.' }, { status: 400 });
			return json({ shelves: [{ title: 'Results', lists: await searchLists(service, q) }] });
		}
		return json({ shelves: await browseLists(service) });
	} catch (err) {
		const message = err instanceof ApiError ? err.message : 'Something went wrong.';
		if (!(err instanceof ApiError)) console.error('Public lists:', err);
		return json({ message }, { status: 502 });
	}
};
