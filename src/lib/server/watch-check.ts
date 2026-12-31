/**
 * Missed-watch check: whether it's on, for whom, and how the last few went.
 *
 * POV tells Trakt or MDBList once that you've watched something. If that one
 * try fails, the watch is lost, though POV still shows it as watched. When
 * this is on, watcher.ts notices what finishes on this box's Kodi and edit.ts
 * checks a few minutes later that it was recorded, adding it if not.
 *
 * Off until someone turns it on, and only for that account: Kodi can't say
 * who's watching. Kept in DATA_DIR like the layouts, so it survives updates.
 * No key or token is stored.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { WatchCheckResult, WatchCheckStatus } from '#lib/watch-check.ts';
import { DATA_DIR } from './data-dir';
import { userPrefix, viewer, type Credential } from './session';
import { waitingEdits } from './waiting';

const FILE = path.join(DATA_DIR, 'watch-check.json');
/** Enough to see whether it's working. */
const KEEP = 5;

export type CheckedAccount = {
	/** `userPrefix()` of the account. */
	account: string;
	uid: number;
	kind: Credential['kind'];
	name: string;
};

type Stored = { on: CheckedAccount | null; recent: WatchCheckResult[] };

let cache: Stored | null = null;
let loading: Promise<Stored> | null = null;
let writing: Promise<void> = Promise.resolve();
let problem: string | null = null;

function load(): Promise<Stored> {
	if (cache) return Promise.resolve(cache);
	loading ??= readFile(FILE, 'utf8')
		.then((text) => {
			const saved = JSON.parse(text) as Partial<Stored>;
			return { on: saved.on ?? null, recent: saved.recent ?? [] };
		})
		// No file yet: never turned on.
		.catch((): Stored => ({ on: null, recent: [] }))
		.then((stored) => (cache = stored));
	return loading;
}

async function save(next: Stored): Promise<void> {
	cache = next;
	const work = writing.then(async () => {
		await mkdir(DATA_DIR, { recursive: true });
		// Write a temporary file, then swap it in: a crash mid-write can't leave half a file.
		const tmp = `${FILE}.tmp`;
		await writeFile(tmp, JSON.stringify({ v: 1, ...next }), { mode: 0o600 });
		await rename(tmp, FILE);
	});
	writing = work.catch(() => {});
	return work;
}

export async function checkedAccount(): Promise<CheckedAccount | null> {
	return (await load()).on;
}

/** Turn it on for the signed-in account (instead of anyone else's), or off. */
export async function setWatchCheck(on: boolean): Promise<void> {
	const stored = await load();
	const { uid, name, cred } = viewer();
	const account = userPrefix();
	problem = null;
	await save({
		on: on ? { account, uid, kind: cred.kind, name } : null,
		// Another account's results aren't this one's to see.
		recent: stored.on?.account === account ? stored.recent : []
	});
}

export async function noteChecking(entry: Omit<WatchCheckResult, 'result'>): Promise<void> {
	const stored = await load();
	const recent = [{ ...entry, result: 'checking' as const }, ...stored.recent].slice(0, KEEP);
	await save({ ...stored, recent });
}

export async function noteResult(id: string, result: WatchCheckResult['result']): Promise<void> {
	const stored = await load();
	if (!stored.recent.some((r) => r.id === id && r.result !== result)) return;
	await save({ ...stored, recent: stored.recent.map((r) => (r.id === id ? { ...r, result } : r)) });
}

export function noteProblem(message: string | null): void {
	problem = message;
}

export async function watchCheckStatus(): Promise<WatchCheckStatus> {
	const { on, recent } = await load();
	const you = on?.account === userPrefix();
	// Unticked or marked by hand since: no longer being checked, so not listed.
	const waiting = new Set((await waitingEdits()).map((w) => w.id));
	return {
		on: on ? { name: on.name, service: on.kind === 'trakt' ? 'Trakt' : 'MDBList', you } : null,
		problem: you ? problem : null,
		recent: you ? recent.filter((r) => r.result !== 'checking' || waiting.has(r.id)) : []
	};
}
