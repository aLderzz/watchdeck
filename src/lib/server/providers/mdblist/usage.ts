/**
 * MDBList request counter (0.9.7).
 *
 * MDBList allows 1,000 requests a day per account. Its own counter only says
 * how many are left, not what spent them, so Watchdeck counts every request
 * it sends: per account, per UTC day (MDBList resets at midnight UTC), by
 * cause and by hour. Settings › Status shows the result.
 *
 * Comparing our count with MDBList's tells you how much was "used elsewhere":
 * POV, the MDBList website, or another copy of Watchdeck using the same key
 * (each copy keeps its own count).
 *
 * Saved in cache/mdblist-usage.json so the counts survive a restart; the last
 * 7 days are kept. Only numbers are stored: no keys, no titles.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CACHE_DIR } from '../../disk-cache';
import { viewer } from '../../session';
import type { DayUsage, UsageReport } from '../provider';
import type { RateLimit } from './client';

/** What a request was for. The order is the order Status lists them in. */
export const CAUSES = {
	check: 'Change check',
	library: 'Library refresh',
	charts: 'Discover charts',
	lists: 'Lists',
	ratings: 'Ratings',
	edits: 'Edits',
	'find-lists': 'Finding lists',
	account: 'Account'
} as const;
export type Cause = keyof typeof CAUSES;

const FILE = path.join(CACHE_DIR, 'mdblist-usage.json');
const KEEP_DAYS = 7;

type Store = Record<string, Record<string, DayUsage>>;
let store: Store | null = null;
let loading: Promise<Store> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function load(): Promise<Store> {
	if (store) return Promise.resolve(store);
	loading ??= readFile(FILE, 'utf8')
		.then((text) => JSON.parse(text) as Store)
		.catch((): Store => ({})) // missing or corrupt: start counting afresh
		.then((s) => (store = s));
	return loading;
}

/** Save a couple of seconds after the last change, dropping days older than a week. */
function saveSoon() {
	if (timer) return;
	timer = setTimeout(() => {
		timer = null;
		if (!store) return;
		const oldest = dayKey(Date.now() - (KEEP_DAYS - 1) * 86_400_000);
		for (const days of Object.values(store)) {
			for (const day of Object.keys(days)) if (day < oldest) delete days[day];
		}
		const tmp = `${FILE}.tmp`;
		mkdir(path.dirname(FILE), { recursive: true })
			.then(() => writeFile(tmp, JSON.stringify(store)))
			.then(() => rename(tmp, FILE))
			.catch((err: unknown) => console.error('Could not save MDBList usage:', err));
	}, 2_000);
	timer.unref?.();
}

const dayKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const emptyDay = (): DayUsage => ({
	total: 0,
	background: 0,
	byCause: {},
	byHour: Array.from({ length: 24 }, () => 0)
});

/**
 * Which cause a request belongs to, from its path. `write` is an edit
 * (`send` in client.ts); reads that POST a body (batch lookups) are reads.
 */
export function causeOf(kind: 'read' | 'write', pathname: string): Cause {
	if (kind === 'write') return 'edits';
	if (pathname === '/sync/last_activities') return 'check';
	if (pathname === '/user') return 'account';
	if (pathname.startsWith('/tmdb/')) return 'ratings';
	if (pathname.startsWith('/lists/official/') || pathname.startsWith('/justwatch/'))
		return 'charts';
	if (pathname === '/lists/search' || pathname === '/lists/top') return 'find-lists';
	if (pathname.startsWith('/lists/')) return 'lists';
	return 'library';
}

/** Marks work as background (Discover's warm-up), so Status can tell it apart. */
const background = new AsyncLocalStorage<true>();
export function inBackground<T>(fn: () => T): T {
	return background.run(true, fn);
}

/**
 * Count one request for the current viewer. `rateLimit` is MDBList's counter
 * from the answer, when it sent one. Never throws: counting must not break a page.
 */
export function countRequest(
	kind: 'read' | 'write',
	pathname: string,
	rateLimit?: RateLimit
): void {
	let uid: number;
	try {
		uid = viewer().uid;
	} catch {
		return;
	}
	// Sign-in checks run as uid 0 before we know whose key it is: not worth counting.
	if (uid === 0) return;
	const now = Date.now();
	const cause = causeOf(kind, pathname);
	const bg = background.getStore() === true;
	void load().then((s) => {
		const day = dayFor(s, uid, now);
		day.total++;
		if (bg) day.background++;
		day.byCause[cause] = (day.byCause[cause] ?? 0) + 1;
		day.byHour[new Date(now).getUTCHours()]++;
		if (rateLimit) see(day, rateLimit, now);
		saveSoon();
	});
}

function dayFor(s: Store, uid: number, now: number): DayUsage {
	const days = (s[String(uid)] ??= {});
	return (days[dayKey(now)] ??= emptyDay());
}

/** Remember MDBList's own counter next to ours at the same moment. */
function see(day: DayUsage, rateLimit: RateLimit, now: number) {
	if (rateLimit.limit === null || rateLimit.remaining === null) return;
	day.lastSeen = {
		limit: rateLimit.limit,
		remaining: rateLimit.remaining,
		ours: day.total,
		at: new Date(now).toISOString(),
		resetsAt: rateLimit.resetsAt
	};
}

/**
 * MDBList's counter from somewhere other than the headers: GET /user puts
 * it in the body when the headers are missing. Call after `countRequest`.
 */
export async function noteCounter(rateLimit: RateLimit): Promise<void> {
	const uid = viewer().uid;
	if (uid === 0) return;
	const now = Date.now();
	see(dayFor(await load(), uid, now), rateLimit, now);
	saveSoon();
}

/** Requests MDBList counted that this copy of Watchdeck didn't send, if we know. */
function elsewhere(day: DayUsage): number | null {
	const seen = day.lastSeen;
	if (!seen) return null;
	return Math.max(0, seen.limit - seen.remaining - seen.ours);
}

/** The current viewer's usage today and on the previous days we have. */
export async function usageReport(): Promise<UsageReport> {
	const s = await load();
	const days = s[String(viewer().uid)] ?? {};
	const todayKey = dayKey(Date.now());
	const today = days[todayKey] ?? emptyDay();
	return {
		today: { ...today, day: todayKey },
		causes: Object.entries(CAUSES).map(([id, label]) => ({ id, label })),
		elsewhere: elsewhere(today),
		days: Object.keys(days)
			.filter((d) => d < todayKey)
			.sort()
			.reverse()
			.slice(0, KEEP_DAYS - 1)
			.map((d) => ({ day: d, total: days[d].total, elsewhere: elsewhere(days[d]) }))
	};
}
