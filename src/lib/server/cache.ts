/**
 * Minimal in-memory cache with per-entry expiry.
 *
 * Keeps us inside MDBList's daily request limit. Errors are remembered
 * briefly too, so reloading a page doesn't hammer a failing API (and spend
 * requests).
 *
 * Last good answer (0.9.0): when a refresh fails (e.g. MDBList's daily limit
 * is used up), the previous answer keeps being served instead of an error,
 * and the page says it's out of date (see `staleNotice`). Expiring an entry
 * (`invalidate`) only marks it for refetching; the old answer stays as that
 * fallback until a new one arrives.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CACHE_DIR } from './disk-cache';

/** A successful answer and when it was fetched. */
type Good = { value: unknown; savedAt: number };
/** `good` is the last success (if any); `error` is set while the latest try failed. */
type Entry = { expires: number; good?: Good; error?: unknown };

const store = new Map<string, Entry>();
const inFlight = new Map<string, Promise<unknown>>();

/** How long a failure is remembered before trying again. */
const ERROR_TTL = 2 * 60_000;

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
	return load(key, ttlMs, fn);
}

/**
 * An answer that's already here (or on its way), without asking for one: for
 * callers that would rather fetch their own than add to the cache.
 */
export function peek<T>(key: string): Promise<T> | undefined {
	const hit = store.get(key);
	if (hit && hit.expires > Date.now() && hit.error === undefined) {
		return Promise.resolve(hit.good!.value as T);
	}
	return inFlight.get(key) as Promise<T> | undefined;
}

async function load<T>(
	key: string,
	ttlMs: number,
	fn: () => Promise<T>,
	/** An older answer to fall back on if this fetch fails (a kept copy from disk). */
	fallback?: Good,
	/** Called with the answer if it's still current when it arrives (to keep it on disk). */
	onCurrent?: (value: T) => void
): Promise<T> {
	const hit = store.get(key);
	if (hit && hit.expires > Date.now()) {
		if (hit.error === undefined) return hit.good!.value as T;
		if (hit.good) return serveStale(key, hit.good, hit.error) as T;
		throw hit.error as Error;
	}

	// If the same key is already being fetched, share that request instead of sending another.
	const pending = inFlight.get(key);
	if (pending) return pending as Promise<T>;

	const startedAt = Date.now();
	const promise: Promise<T> = fn()
		.then((value) => {
			// Outdated while it was being fetched (e.g. + tapped mid-load): give this
			// answer to whoever asked, but don't keep it as current.
			const good = { value, savedAt: Date.now() };
			if (inFlight.get(key) === promise) {
				store.set(key, { expires: Date.now() + ttlMs, good });
				clearStale(key);
				onCurrent?.(value);
				sweep();
				return value;
			}
			// It's only a better fallback, unless a request sent after it already answered.
			const entry = store.get(key);
			if (!entry?.good || entry.good.savedAt < startedAt) {
				store.set(key, { expires: 0, ...entry, good });
			}
			return value;
		})
		.catch((err: unknown) => {
			const entry = store.get(key);
			const good = entry?.good ?? fallback;
			if (inFlight.get(key) === promise) {
				store.set(key, { expires: Date.now() + ERROR_TTL, good, error: err });
			} else if (entry?.good && entry.good.savedAt >= startedAt) {
				// An outdated request failed, but a later one has answered: use that.
				return entry.good.value as T;
			}
			if (good) return serveStale(key, good, err) as T;
			throw err;
		})
		.finally(() => {
			if (inFlight.get(key) === promise) inFlight.delete(key);
		});

	inFlight.set(key, promise);
	return promise;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** How often to look for old entries, and how long past expiry a TMDB one is kept as a fallback. */
const SWEEP_EVERY = 10 * MINUTE;
const TMDB_GRACE = HOUR;
let lastSweep = 0;

/**
 * Free TMDB answers that expired a while ago. Each title page is a few hundred
 * KB, and without this every title ever opened stayed in memory until a
 * restart. Library entries are left alone: they're small, and an old copy is
 * the fallback when the tracker can't answer.
 */
function sweep(): void {
	const now = Date.now();
	if (now - lastSweep < SWEEP_EVERY) return;
	lastSweep = now;
	for (const [key, entry] of store) {
		if (key.startsWith('tmdb:') && now - entry.expires > TMDB_GRACE) store.delete(key);
	}
}

/**
 * Mark every entry whose key starts with `prefix` for refetching (edits,
 * changes seen by the change check, Settings › Resync). The old answers stay
 * as a fallback in case the refetch fails.
 */
export function invalidate(prefix: string): void {
	for (const [key, entry] of store) {
		if (!key.startsWith(prefix)) continue;
		if (entry.good) entry.expires = 0;
		else store.delete(key);
	}
	// Requests already on their way may miss the change: ask again next time.
	for (const key of inFlight.keys()) if (key.startsWith(prefix)) inFlight.delete(key);
	void outdateKept(prefix);
}

/** Drop every entry whose key starts with `prefix` for good, fallbacks too (signing out). */
export function forget(prefix: string): void {
	for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
	for (const key of staleKeys.keys()) if (key.startsWith(prefix)) staleKeys.delete(key);
	void forgetKept(prefix);
}

// ---------------------------------------------------------------------------
// "Out of date" notice (0.9.0)
// ---------------------------------------------------------------------------

/** Keys served from an old answer recently: when that answer is from, and why. */
const staleKeys = new Map<string, { savedAt: number; servedAt: number; message: string }>();
/** Only answers served stale this recently count toward the notice. */
const NOTICE_WINDOW = 10 * MINUTE;

function serveStale(key: string, good: Good, err: unknown): unknown {
	const message = err instanceof Error ? err.message : 'The service did not answer.';
	staleKeys.set(key, { savedAt: good.savedAt, servedAt: Date.now(), message });
	return good.value;
}

function clearStale(key: string) {
	staleKeys.delete(key);
}

export type StaleNotice = { since: string; message: string };

/**
 * If any data for keys starting with `prefix` was served from an old answer
 * in the last few minutes: the oldest such answer's time, and why. The layout
 * shows it as an "out of date" line.
 */
export function staleNotice(prefix: string): StaleNotice | null {
	const now = Date.now();
	let oldest: { savedAt: number; message: string } | null = null;
	for (const [key, note] of staleKeys) {
		if (now - note.servedAt > NOTICE_WINDOW) {
			staleKeys.delete(key);
			continue;
		}
		if (key.startsWith(prefix) && (!oldest || note.savedAt < oldest.savedAt)) oldest = note;
	}
	return oldest ? { since: new Date(oldest.savedAt).toISOString(), message: oldest.message } : null;
}

// ---------------------------------------------------------------------------
// Kept copies (Phase 11): the main library lists survive a server restart.
// ---------------------------------------------------------------------------

/**
 * After a restart the in-memory cache is empty. For a few key lists (Up Next,
 * watchlist, history, calendar) we also keep the last answer in
 * cache/library.json, so they serve straight after a restart.
 *
 * Since 0.9.0 a copy younger than its TTL is simply used (the change check in
 * freshness.ts says when something changed), and an older or outdated copy is
 * still the fallback if the refetch fails, for up to a week.
 *
 * Values must be plain JSON (no Map or Set).
 */
const KEPT_FILE = path.join(CACHE_DIR, 'library.json');
const KEPT_MAX_AGE = 7 * DAY;
/** `outdated`: something changed since (an edit, Resync): refetch, but keep as the fallback. */
type Kept = { value: unknown; savedAt: number; outdated?: boolean };
let kept: Map<string, Kept> | null = null;
let keptLoading: Promise<Map<string, Kept>> | null = null;
let keptTimer: ReturnType<typeof setTimeout> | null = null;

function loadKept(): Promise<Map<string, Kept>> {
	if (kept) return Promise.resolve(kept);
	keptLoading ??= readFile(KEPT_FILE, 'utf8')
		.then((text) => new Map(Object.entries(JSON.parse(text) as Record<string, Kept>)))
		.catch(() => new Map<string, Kept>())
		.then((map) => (kept = map));
	return keptLoading;
}

function saveKeptSoon() {
	if (keptTimer) return;
	keptTimer = setTimeout(() => {
		keptTimer = null;
		if (!kept) return;
		const now = Date.now();
		for (const [key, entry] of kept) if (now - entry.savedAt > KEPT_MAX_AGE) kept.delete(key);
		const tmp = `${KEPT_FILE}.tmp`;
		mkdir(path.dirname(KEPT_FILE), { recursive: true })
			.then(() => writeFile(tmp, JSON.stringify(Object.fromEntries(kept ?? []))))
			.then(() => rename(tmp, KEPT_FILE))
			.catch((err: unknown) => console.error('Could not save library cache:', err));
	}, 2_000);
}

async function outdateKept(prefix: string) {
	const map = await loadKept();
	let changed = false;
	for (const [key, entry] of map) {
		if (key.startsWith(prefix) && !entry.outdated) {
			entry.outdated = true;
			changed = true;
		}
	}
	if (changed) saveKeptSoon();
}

async function forgetKept(prefix: string) {
	const map = await loadKept();
	let changed = false;
	for (const key of map.keys()) {
		if (key.startsWith(prefix)) {
			map.delete(key);
			changed = true;
		}
	}
	if (changed) saveKeptSoon();
}

/** Read a small value saved with `keep` (e.g. the change check's last answer). */
export async function readKept<T>(key: string): Promise<T | undefined> {
	return (await loadKept()).get(key)?.value as T | undefined;
}

/** Save a small plain-JSON value in cache/library.json (kept for up to a week). */
export async function keep(key: string, value: unknown): Promise<void> {
	(await loadKept()).set(key, { value, savedAt: Date.now() });
	saveKeptSoon();
}

/** Like `cached`, plus a kept copy on disk that is served straight after a restart. */
export async function cachedKept<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
	// Only an answer that's still current: an outdated one on disk would be
	// served as up to date after a restart.
	const keepIt = (value: T) => void keep(key, value);
	if (store.has(key)) return load(key, ttlMs, fn, undefined, keepIt);
	const copy = (await loadKept()).get(key);
	if (copy && !copy.outdated && Date.now() - copy.savedAt < ttlMs) {
		// Still current: use it as if it had been fetched at savedAt.
		store.set(key, { expires: copy.savedAt + ttlMs, good: copy });
		return copy.value as T;
	}
	return load(key, ttlMs, fn, copy, keepIt);
}

/**
 * `cachedKept` for answers that aren't plain JSON (Sets and Maps, 0.9.7):
 * `toJson` turns the answer into something JSON can hold for the disk copy,
 * `fromJson` turns it back. The converted value is remembered per stored
 * copy, so a cache hit doesn't rebuild a Set of thousands of ids.
 */
const converted = new WeakMap<object, unknown>();

export async function keptAs<T, J extends object>(
	key: string,
	ttlMs: number,
	fn: () => Promise<T>,
	toJson: (value: T) => J,
	fromJson: (json: J) => T
): Promise<T> {
	const json = await cachedKept(key, ttlMs, async () => toJson(await fn()));
	if (converted.has(json)) return converted.get(json) as T;
	const value = fromJson(json);
	converted.set(json, value);
	return value;
}
