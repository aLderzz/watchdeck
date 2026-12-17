/**
 * Minimal in-memory cache with per-entry expiry.
 *
 * Keeps us inside MDBList's daily request limit. It is lost on restart, which
 * is fine for now; swap for SQLite later if needed. Errors are remembered
 * briefly too, so reloading a page doesn't hammer a failing API (and spend
 * requests); Refresh buttons clear them.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CACHE_DIR } from './disk-cache';

type Entry = { value: unknown; expires: number; failed?: boolean };

const store = new Map<string, Entry>();
const inFlight = new Map<string, Promise<unknown>>();

/** How long a failure is remembered before trying again. */
const ERROR_TTL = 2 * 60_000;

export async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
	const hit = store.get(key);
	if (hit && hit.expires > Date.now()) {
		if (hit.failed) throw hit.value;
		return hit.value as T;
	}

	// If the same key is already being fetched, share that request instead of sending another.
	const pending = inFlight.get(key);
	if (pending) return pending as Promise<T>;

	const promise = fn()
		.then((value) => {
			store.set(key, { value, expires: Date.now() + ttlMs });
			return value;
		})
		.catch((err: unknown) => {
			store.set(key, { value: err, expires: Date.now() + ERROR_TTL, failed: true });
			throw err;
		})
		.finally(() => inFlight.delete(key));

	inFlight.set(key, promise);
	return promise;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Drop every entry whose key starts with `prefix` (used by Refresh buttons and edits). */
export function invalidate(prefix: string): void {
	for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
	void forgetKept(prefix);
}

// ---------------------------------------------------------------------------
// Kept copies (Phase 11): the main library lists survive a server restart.
// ---------------------------------------------------------------------------

/**
 * After a restart the in-memory cache is empty, so the first page load would
 * wait for MDBList. For a few key lists (Up Next, watchlist, history,
 * calendar) we also keep the last answer in cache/library.json: right after a
 * restart that copy is shown at once while a fresh one loads in the
 * background. Copies older than a day are ignored, and Refresh or any edit
 * deletes them, so a stale copy never outlives a change you made.
 *
 * Values must be plain JSON (no Map or Set).
 */
const KEPT_FILE = path.join(CACHE_DIR, 'library.json');
const KEPT_MAX_AGE = 24 * 60 * 60_000;
type Kept = { value: unknown; savedAt: number };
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

/** Like `cached`, plus a kept copy on disk that is served straight after a restart. */
export async function cachedKept<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
	const fetchAndKeep = async () => {
		const value = await fn();
		(await loadKept()).set(key, { value, savedAt: Date.now() });
		saveKeptSoon();
		return value;
	};
	if (!store.has(key)) {
		const copy = (await loadKept()).get(key);
		if (copy && Date.now() - copy.savedAt < KEPT_MAX_AGE) {
			// Fill in the background; errors are cached briefly as usual.
			cached(key, ttlMs, fetchAndKeep).catch(() => {});
			return copy.value as T;
		}
	}
	return cached(key, ttlMs, fetchAndKeep);
}
