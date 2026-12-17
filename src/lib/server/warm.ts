/**
 * Gets Discover ready in the background (Phase 13).
 *
 * Discover is the slowest page to load from cold: it gathers charts, trending
 * lists and your taste from MDBList and TMDB. Its caches live in memory, so
 * they start empty after every restart (on the Kodi box, every time the box
 * boots). A few seconds after a signed-in person opens any page, we load
 * Discover's shelves into the cache for them, so tapping Discover is quick.
 *
 * It only fills the same caches the page uses: once they're warm the calls
 * are free, and a cold refresh costs about 30 MDBList requests every 6–12
 * hours, the same as opening Discover yourself.
 */
import {
	getListShelves,
	getMostWatched,
	getServiceCharts,
	getTaste,
	getTrending
} from './discover';
import { runAs, type Viewer } from './session';

/** Wait this long after a page load, so the page itself gets MDBList first. */
const DELAY_MS = 5_000;
/** Check each person at most this often (the caches last much longer). */
const EVERY_MS = 30 * 60_000;

const lastWarmed = new Map<string, number>();

export function warmDiscover(viewer: Viewer): void {
	const key = `${viewer.uid}:${viewer.region}`;
	if (Date.now() - (lastWarmed.get(key) ?? 0) < EVERY_MS) return;
	lastWarmed.set(key, Date.now());
	setTimeout(() => {
		// runAs: the MDBList and TMDB calls need to know whose library this is.
		runAs(viewer, () => {
			void Promise.allSettled([
				getTaste(),
				getListShelves(),
				getServiceCharts(),
				getTrending(),
				getMostWatched()
			]);
		});
	}, DELAY_MS).unref();
}
