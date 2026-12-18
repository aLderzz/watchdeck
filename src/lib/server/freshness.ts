/**
 * The change check (0.9.0): cache your library until something changes,
 * instead of refetching everything every 15 minutes.
 *
 * Library data is now cached for a day. While you use the app, at most every
 * 5 minutes, we ask the tracker one cheap question: when did your watches,
 * watchlist, dropped shows and lists last change? (MDBList and Trakt both
 * answer it with /sync/last_activities.) Only the parts whose time moved are
 * refetched, so a check where nothing changed costs one request instead of
 * about ten. That also picks up changes made outside Watchdeck, such as POV
 * marking an episode watched or an edit on the MDBList website.
 *
 * Some things change with the date, not with anything you do: Up Next's
 * "new episode" badges, This week and the calendar. No activity time covers
 * those, so they refresh when the day changes, and once more after 06:00 UTC
 * so US evening shows (which air after midnight UK time) still turn up the
 * same morning. Before 0.9.7 this was every 6 hours, which spent requests
 * on data that rarely moves during the day.
 *
 * Pull-to-refresh runs the check straight away (`force`), and Settings ›
 * Resync still refetches everything.
 */
import { invalidate, keep, MINUTE, readKept } from './cache';
import { prefix } from './library';
import { provider, type Activities } from './providers';

/** How often a page load may ask the tracker what changed. */
const CHECK_EVERY = 5 * MINUTE;
/** The UTC hour after which the date-based parts refresh a second time. */
const MORNING_HOUR = 6;

/**
 * Which cached library keys (after the per-user `library:` prefix) each kind
 * of change makes stale. Keys are prefixes: 'list:' covers every list.
 */
const AFFECTS: Record<keyof Activities, string[]> = {
	// Up Next, upcoming episodes and the calendar follow the shows you watch.
	watched: [
		'watched-',
		'history',
		'upnext',
		'upcoming',
		'calendar',
		'plays:',
		'episodes-watched:',
		'discover:taste'
	],
	// The watchlist also feeds upcoming episodes and the calendar.
	watchlist: ['watchlist', 'upcoming', 'calendar'],
	// Dropped shows leave Up Next.
	dropped: ['dropped', 'upnext', 'watched-'],
	lists: ['own-lists', 'list-info:', 'list:'],
	liked: ['liked', 'list-info:', 'list:']
};

/** Parts that go stale with the date. */
const BY_DATE = ['upnext', 'upcoming', 'calendar'];

/** When the date-based parts last refreshed: which day, and whether after the morning hour. */
type Clock = { day: string; morning: boolean };

/** Per person: when we last asked, and the check running now (shared). */
const lastCheck = new Map<string, number>();
const running = new Map<string, Promise<void>>();

/**
 * Refetch whatever changed since the last check. Cheap to call on every page
 * load: it asks the tracker at most every 5 minutes (unless `force`), and
 * never throws (if the tracker can't answer, the cache stays as it is).
 */
export function checkForChanges(force = false): Promise<void> {
	const p = prefix();
	const pending = running.get(p);
	if (pending) return pending;
	if (!force && Date.now() - (lastCheck.get(p) ?? 0) < CHECK_EVERY) return Promise.resolve();
	lastCheck.set(p, Date.now());

	const work = check(p)
		.catch((err: unknown) => {
			// Rate limited or offline: keep what we have and try again next time.
			if (!(err instanceof Error && err.name === 'ApiError')) {
				console.error('Change check failed:', err);
			}
		})
		.finally(() => running.delete(p));
	running.set(p, work);
	return work;
}

async function check(p: string): Promise<void> {
	const drop = (keys: string[]) => {
		for (const key of keys) invalidate(`${p}${key}`);
	};

	// 1. The date-based parts: no request needed to know they're due.
	const now = new Date();
	const day = now.toISOString().slice(0, 10);
	const morning = now.getUTCHours() >= MORNING_HOUR;
	const clock = await readKept<Clock>(`${p}clock:v2`);
	if (!clock || clock.day !== day || (morning && !clock.morning)) {
		if (clock) drop(BY_DATE);
		await keep(`${p}clock:v2`, { day, morning } satisfies Clock);
	}

	// 2. One request: what changed since last time?
	const latest = await provider().lastActivities();
	const seen = await readKept<Activities>(`${p}activities:v1`);
	if (!seen) {
		// First check for this account (or after a week away): we can't tell
		// what's changed since the cached copies were made, so refetch them all.
		drop(Object.values(AFFECTS).flat());
	} else {
		for (const kind of Object.keys(AFFECTS) as (keyof Activities)[]) {
			if (latest[kind] !== seen[kind]) drop(AFFECTS[kind]);
		}
	}
	await keep(`${p}activities:v1`, latest);
}
