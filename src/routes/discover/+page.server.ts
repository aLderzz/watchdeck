import { heroItems } from '#lib/server/discover.ts';
import { getLayout } from '#lib/server/layouts.ts';
import { loadShelfViews } from '#lib/server/shelf-views.ts';
import { noteDiscoverVisit } from '#lib/server/warm.ts';
import type { PageServerLoad } from './$types';

/** Discover: your shelves (customisable Discover, 0.6.0), with a banner of top picks on top. */
export const load: PageServerLoad = async () => {
	// Tells the background warm-up that Discover is in use (0.9.7).
	void noteDiscoverVisit();
	const layout = await getLayout('discover');
	// The banner is built from your top picks, so taste always loads here.
	const { views, picks, watched, watchlist } = await loadShelfViews(layout.shelves, true);
	const hero = await heroItems(picks.map((i) => ({ ...i, note: 'Top pick for you' })));
	return { hero, shelves: views, watched, watchlist };
};
