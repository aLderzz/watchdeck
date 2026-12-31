/**
 * Changes waiting to be sent ("I've watched this"): when MDBList, Trakt or
 * TMDB can't be reached, or MDBList's daily limit is used up, a change is
 * kept here and sent later instead of being lost.
 *
 * This file only stores the changes and works out how the library looks with
 * them applied, so a title you've just added doesn't lose its tick while it
 * waits. Sending them is edit.ts's job.
 *
 * Kept in DATA_DIR, so a restart loses nothing, and keyed by `userPrefix()`
 * like the layouts. It never holds an API key or a token: an MDBList key only
 * lives in the phone's cookie, so those changes go out while the app is open.
 * The file is written only when a change joins, leaves or is altered, not on
 * every retry, to spare the box's memory card.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { EditAction, EpisodeRef, WaitingSummary } from '#lib/edit.ts';
import type { UpNextItem } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import { DATA_DIR } from './data-dir';
import { userPrefix } from './session';

const FILE = path.join(DATA_DIR, 'waiting-edits.json');
/** Far more than anyone taps during an outage; stops the file growing for ever. */
const MAX_WAITING = 300;

/**
 * A missed-watch check: something finished on Kodi that POV has probably
 * recorded already. It's only sent if it turns out not to be.
 */
export type Check = {
	/** Don't look before this time (Unix ms): POV's own try may still be arriving. */
	after: number;
	/** The film's or show's name in Kodi, to be sure the TMDB id is right. */
	name: string;
};

export type Waiting = {
	id: string;
	change: EditAction;
	/** Set when the service refused it for good, e.g. it doesn't know the title. */
	failed?: string;
	check?: Check;
};

type Stored = Record<string, Waiting[]>;

let cache: Stored | null = null;
let loading: Promise<Stored> | null = null;
/** Writes run one after another, so two quick saves can't overwrite each other. */
let writing: Promise<void> = Promise.resolve();
/** Why each account's changes are waiting, for the line at the top of the page. */
const reasons = new Map<string, string>();

function load(): Promise<Stored> {
	if (cache) return Promise.resolve(cache);
	loading ??= readFile(FILE, 'utf8')
		.then((text) => (JSON.parse(text) as { waiting?: Stored }).waiting ?? {})
		// No file yet: nothing has ever had to wait.
		.catch((): Stored => ({}))
		.then((stored) => (cache = stored));
	return loading;
}

function save(stored: Stored): Promise<void> {
	const work = writing.then(async () => {
		await mkdir(DATA_DIR, { recursive: true });
		// Write a temporary file, then swap it in: a crash mid-write can't leave half a file.
		const tmp = `${FILE}.tmp`;
		await writeFile(tmp, JSON.stringify({ v: 1, waiting: stored }), { mode: 0o600 });
		await rename(tmp, FILE);
	});
	// One failed write (a full card) mustn't stop the ones after it.
	writing = work.catch(() => {});
	return work;
}

/** One shared empty list, so "nothing changed" can be told by comparing. */
const NONE: readonly Waiting[] = [];

/** The signed-in account's waiting changes, oldest first. */
export async function waitingEdits(): Promise<readonly Waiting[]> {
	return (await load())[userPrefix()] ?? NONE;
}

/** Accounts with something still to send. */
export async function accountsWaiting(): Promise<string[]> {
	const stored = await load();
	return Object.keys(stored).filter((account) => stored[account].some((w) => !w.failed));
}

async function replace(next: Waiting[]): Promise<void> {
	const stored = await load();
	const account = userPrefix();
	const before = stored[account];
	if (next.length) stored[account] = next;
	else delete stored[account];
	try {
		await save(stored);
	} catch (err) {
		// Not on disk, so don't act as if it were.
		if (before) stored[account] = before;
		else delete stored[account];
		throw err;
	}
}

export async function addWaiting(change: EditAction, check?: Check): Promise<Waiting> {
	const now = await waitingEdits();
	if (now.length >= MAX_WAITING) throw new Error('Too many changes are already waiting.');
	const added: Waiting = { id: randomUUID(), change, ...(check && { check }) };
	await replace([...now, added]);
	return added;
}

/** Change or remove (null) waiting changes. Writes only if something is different. */
export async function updateWaiting(fn: (w: Waiting) => Waiting | null): Promise<void> {
	const now = await waitingEdits();
	const next = now.map(fn).filter((w) => w !== null);
	if (next.length === now.length && next.every((w, i) => w === now[i])) return;
	await replace(next);
}

export function setWaitingReason(message: string): void {
	reasons.set(userPrefix(), message);
}

/** For the line at the top of the page, or null when nothing is waiting. */
export async function waitingSummary(): Promise<WaitingSummary | null> {
	const all = await waitingEdits();
	if (!all.length) return null;
	return {
		count: all.filter((w) => !w.failed && !w.check).length,
		checking: all.filter((w) => w.check).length,
		reason: reasons.get(userPrefix()) ?? null,
		failed: all.flatMap((w) => (w.failed ? [{ id: w.id, message: w.failed }] : []))
	};
}

// ---------------------------------------------------------------------------
// The library as it will be once they're sent
// ---------------------------------------------------------------------------

/** Only changes that still have a chance of being sent. */
const live = async () => (await waitingEdits()).filter((w) => !w.failed).map((w) => w.change);

/** Titles waiting to join (true) or leave (false) the watchlist. */
export async function waitingWatchlist(): Promise<{ type: MediaType; id: number; on: boolean }[]> {
	return (await live()).flatMap((c) =>
		c.action === 'watchlist-add' || c.action === 'watchlist-remove'
			? [{ type: c.type, id: c.tmdbId, on: c.action === 'watchlist-add' }]
			: []
	);
}

/** Watched films with the waiting changes applied. The same set when there are none. */
export async function withWaitingFilms(movies: Set<number>): Promise<Set<number>> {
	const films = (await live()).filter(
		(c) => c.action === 'movie-watched' || c.action === 'movie-unwatched'
	);
	if (!films.length) return movies;
	const out = new Set(movies);
	for (const c of films) {
		if (c.action === 'movie-watched') out.add(c.tmdbId);
		else out.delete(c.tmdbId);
	}
	return out;
}

const keyOf = (e: EpisodeRef) => `${e.season}:${e.number}`;

/**
 * Which episodes "I've watched this" means. Only ones that had aired when
 * you tapped, so an episode that comes out while it waits isn't ticked.
 */
export function episodesInScope<T extends EpisodeRef & { airDate: string | null }>(
	change: Extract<EditAction, { action: 'show-watched' }>,
	episodes: T[]
): T[] {
	const day = (change.watchedAt ?? new Date().toISOString()).slice(0, 10);
	const aired = episodes.filter((e) => e.season > 0 && e.airDate && e.airDate <= day);
	if (change.scope === 'latest') return aired.slice(-1);
	if (change.scope === 'season') return aired.filter((e) => e.season <= (change.season ?? 0));
	return aired;
}

/** A show's watched "season:episode" keys with the waiting changes applied. */
export async function withWaitingEpisodes(
	tmdbId: number,
	watched: string[],
	episodes: (EpisodeRef & { airDate: string | null })[]
): Promise<string[]> {
	const out = new Set(watched);
	for (const c of await live()) {
		if (!('tmdbId' in c) || c.tmdbId !== tmdbId) continue;
		if (c.action === 'episodes-watched') for (const e of c.episodes) out.add(keyOf(e));
		if (c.action === 'episodes-unwatched') for (const e of c.episodes) out.delete(keyOf(e));
		if (c.action === 'show-watched') {
			for (const e of episodesInScope(c, episodes)) out.add(keyOf(e));
		}
	}
	return [...out];
}

/** Up Next without episodes you've ticked that are still waiting to be sent. */
export async function withoutWaitingEpisodes(items: UpNextItem[]): Promise<UpNextItem[]> {
	const changes = await live();
	if (!changes.length) return items;
	return items.filter(
		(item) =>
			!changes.some((c) => {
				if (c.action === 'show-watched') {
					if (c.tmdbId !== item.tmdbId || c.scope === 'latest') return false;
					return c.scope === 'all' || (item.season ?? Infinity) <= (c.season ?? 0);
				}
				return (
					c.action === 'episodes-watched' &&
					c.tmdbId === item.tmdbId &&
					c.episodes.some((e) => e.season === item.season && e.number === item.episode)
				);
			})
	);
}
