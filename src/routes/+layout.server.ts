import { staleNotice } from '#lib/server/cache.ts';
import { check } from '#lib/server/errors.ts';
import { readKodi, summarise } from '#lib/server/kodi.ts';
import { getShowStates, getWatchlistMarks, prefix } from '#lib/server/library.ts';
import { provider } from '#lib/server/providers/index.ts';
import { readHideSpoilers, readTheme } from '#lib/server/session.ts';
import { waitingSummary } from '#lib/server/waiting.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, cookies, url }) => {
	// Reading the path makes this rerun on every navigation, so the out-of-date
	// line below stays current (0.9.0). Show states come from the cache.
	void url.pathname;
	// In progress / new season / new episode for started shows, for poster tags (Phase 12).
	const [states, marks] = locals.user
		? await Promise.all([check(getShowStates), check(getWatchlistMarks)])
		: [null, null];
	return {
		user: locals.user,
		// Kodi box names for the Play buttons (never their logins).
		kodi: locals.user ? summarise(readKodi(cookies)) : null,
		showStates: states?.ok ? states.data : {},
		// What the + on every poster needs; null hides it (one-tap +).
		marks: marks?.ok ? marks.data : null,
		// Blur stills and synopses of episodes you haven't watched (Settings, 0.7.0).
		hideSpoilers: readHideSpoilers(cookies),
		// Light, dark or the phone's setting (More, black glass look).
		theme: readTheme(cookies),
		// Set while some of the page comes from an older copy because the tracker
		// refused (e.g. MDBList's daily limit is used up): when it's from, and why (0.9.0).
		stale: locals.user ? staleNotice(prefix()) : null,
		// Changes saved here that the tracker hasn't got yet ("I've watched this").
		waiting: locals.user ? await waitingSummary() : null,
		// What's left of MDBList's daily allowance, from the latest answer (no
		// extra request). Home shows a line when it runs low (0.9.7).
		budget: locals.user ? (provider().budget?.() ?? null) : null
	};
};
