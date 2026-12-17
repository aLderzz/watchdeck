/**
 * Small persistent cache: a JSON file per "store" under ./cache/ (gitignored),
 * or under CACHE_DIR when set (the Kodi add-on points it at its data folder).
 *
 * Used for MDBList ratings, which may be cached for up to 7 days for personal
 * use. Surviving restarts means each title costs one MDBList request a week,
 * not one per server start. Swap for SQLite if it ever grows large.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as env from '$app/env/private';

type Entry = { value: unknown; expires: number };

/** Where every cache file lives. Shared with the kept library copy in cache.ts. */
export const CACHE_DIR = path.resolve(env.CACHE_DIR ?? 'cache');
const DIR = CACHE_DIR;
const WRITE_DELAY_MS = 2_000;

class DiskStore {
	private entries: Map<string, Entry> | null = null;
	private loading: Promise<Map<string, Entry>> | null = null;
	private inFlight = new Map<string, Promise<unknown>>();
	private writeTimer: ReturnType<typeof setTimeout> | null = null;

	constructor(private readonly file: string) {}

	private load(): Promise<Map<string, Entry>> {
		if (this.entries) return Promise.resolve(this.entries);
		this.loading ??= readFile(this.file, 'utf8')
			.then((text) => new Map(Object.entries(JSON.parse(text) as Record<string, Entry>)))
			.catch(() => new Map<string, Entry>()) // missing or corrupt file: start empty
			.then((map) => (this.entries = map));
		return this.loading;
	}

	/** Write at most every couple of seconds, dropping expired entries. */
	private scheduleWrite() {
		if (this.writeTimer) return;
		this.writeTimer = setTimeout(() => {
			this.writeTimer = null;
			void this.write();
		}, WRITE_DELAY_MS);
	}

	private async write() {
		if (!this.entries) return;
		const now = Date.now();
		for (const [key, entry] of this.entries) if (entry.expires <= now) this.entries.delete(key);
		try {
			await mkdir(DIR, { recursive: true });
			// Write to a temp file then rename, so a crash mid-write can't corrupt the cache.
			const tmp = `${this.file}.tmp`;
			await writeFile(tmp, JSON.stringify(Object.fromEntries(this.entries)));
			await rename(tmp, this.file);
		} catch (err) {
			console.error('Could not save disk cache:', err);
		}
	}

	/** Store a value we already have (e.g. ratings that came with a list), unless a fresh one exists. */
	async setIfMissing(key: string, ttlMs: number, value: unknown): Promise<void> {
		const entries = await this.load();
		const hit = entries.get(key);
		if (hit && hit.expires > Date.now()) return;
		entries.set(key, { value, expires: Date.now() + ttlMs });
		this.scheduleWrite();
	}

	async get<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
		const entries = await this.load();
		const hit = entries.get(key);
		if (hit && hit.expires > Date.now()) return hit.value as T;

		const pending = this.inFlight.get(key);
		if (pending) return pending as Promise<T>;

		const promise = fn()
			.then((value) => {
				entries.set(key, { value, expires: Date.now() + ttlMs });
				this.scheduleWrite();
				return value;
			})
			.finally(() => this.inFlight.delete(key));
		this.inFlight.set(key, promise);
		return promise;
	}
}

const stores = new Map<string, DiskStore>();

function storeFor(name: string): DiskStore {
	let s = stores.get(name);
	if (!s) stores.set(name, (s = new DiskStore(path.join(DIR, `${name}.json`))));
	return s;
}

/** Like `cached`, but persisted to cache/<store>.json. Only successes are cached. */
export function cachedOnDisk<T>(
	store: string,
	key: string,
	ttlMs: number,
	fn: () => Promise<T>
): Promise<T> {
	return storeFor(store).get(key, ttlMs, fn);
}

/** Put a known value into a disk store without fetching (keeps any fresh existing entry). */
export function primeOnDisk(
	store: string,
	key: string,
	ttlMs: number,
	value: unknown
): Promise<void> {
	return storeFor(store).setIfMissing(key, ttlMs, value);
}
