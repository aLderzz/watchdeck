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
 * are free. Since 0.9.7 it only runs for people who opened Discover in the
 * last 3 days, and the caches survive restarts, so a reboot costs nothing.
 */
import {
	getListShelves,
	getMostWatched,
	getServiceCharts,
	getTaste,
	getTrending
} from './discover';
import { inBackground } from './providers/mdblist/usage';
import { DAY, HOUR, keep, readKept } from './cache';
import { runAs, userPrefix, type Viewer } from './session';

/** Wait this long after a page load, so the page itself gets MDBList first. */
const DELAY_MS = 5_000;
/** Check each person at most this often (the caches last much longer). */
const EVERY_MS = 30 * 60_000;

const lastWarmed = new Map<string, number>();

/**
 * Warm Discover only for people who use it (0.9.7): if you haven't opened it
 * for this long, the warm-up would spend MDBList requests on shelves nobody
 * looks at. Opening Discover once starts it again.
 */
const VISITED_WITHIN = 3 * DAY;
const visitKey = () => `${userPrefix()}discover-visit:v1`;

/** Discover's page load calls this, so the warm-up knows it's wanted. */
export async function noteDiscoverVisit(): Promise<void> {
	const last = await readKept<number>(visitKey());
	// Saving rewrites cache/library.json, so do it at most once an hour.
	if (!last || Date.now() - last > HOUR) await keep(visitKey(), Date.now());
}

export function warmDiscover(viewer: Viewer): void {
	const key = `${viewer.uid}:${viewer.region}`;
	if (Date.now() - (lastWarmed.get(key) ?? 0) < EVERY_MS) return;
	lastWarmed.set(key, Date.now());
	setTimeout(() => {
		// runAs: the MDBList and TMDB calls need to know whose library this is.
		// inBackground: Settings › Status counts these requests as background use (0.9.7).
		void runAs(viewer, () =>
			inBackground(async () => {
				const visited = await readKept<number>(visitKey());
				if (!visited || Date.now() - visited > VISITED_WITHIN) return;
				// Since 0.9.7 these caches are kept on disk, so this only refills
				// the shelves that have actually expired.
				await Promise.allSettled([
					getTaste(),
					getListShelves(),
					getServiceCharts(),
					getTrending(),
					getMostWatched()
				]);
			})
		);
	}, DELAY_MS).unref();
}
