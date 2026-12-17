import { check } from '#lib/server/errors.ts';
import { readKodi, summarise } from '#lib/server/kodi.ts';
import { getShowStates } from '#lib/server/library.ts';
import { readHideSpoilers } from '#lib/server/session.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies }) => {
	// In progress / new season / new episode for started shows, for poster tags (Phase 12).
	const states = locals.user ? await check(getShowStates) : null;
	return {
		user: locals.user,
		// Kodi box names for the Play buttons (never their logins).
		kodi: locals.user ? summarise(readKodi(cookies)) : null,
		showStates: states?.ok ? states.data : {},
		// Blur stills and synopses of episodes you haven't watched (Settings, 0.7.0).
		hideSpoilers: readHideSpoilers(cookies)
	};
};
