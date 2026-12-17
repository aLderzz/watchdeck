/**
 * Saved Discover layouts, one per account (customisable Discover, 0.6.0).
 *
 * Why on the box rather than in a cookie: a cookie belongs to one phone, and
 * the layout should follow you to every phone you sign in on. Neither MDBList
 * nor Trakt has anywhere to keep app settings, so the box keeps them, in one
 * small JSON file in DATA_DIR, next to the Trakt sign-ins.
 *
 * Keyed by `userPrefix()` (`u<uid>:` for MDBList, `t<uid>:` for Trakt), so the
 * same account gets the same layout whichever phone it uses. Nothing secret is
 * stored (shelf names and list ids), so the file isn't encrypted.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defaultLayout, parseLayout, type Layout } from '#lib/shelves.ts';
import { DATA_DIR } from './data-dir';
import { userPrefix } from './session';

const FILE = path.join(DATA_DIR, 'discover-layouts.json');

type Stored = Record<string, Layout>;

let cache: Stored | null = null;
let loading: Promise<Stored> | null = null;
/** Writes run one after another, so two quick saves can't overwrite each other. */
let writing: Promise<void> = Promise.resolve();

function load(): Promise<Stored> {
	if (cache) return Promise.resolve(cache);
	loading ??= readFile(FILE, 'utf8')
		.then((text) => {
			const raw = JSON.parse(text) as { layouts?: Record<string, unknown> };
			const stored: Stored = {};
			// Check each saved layout again: a bad one falls back to the default.
			for (const [account, layout] of Object.entries(raw.layouts ?? {})) {
				const parsed = parseLayout(layout);
				if (typeof parsed !== 'string') stored[account] = parsed;
			}
			return stored;
		})
		// No file yet (nobody has changed their layout): everyone has the default.
		.catch(() => ({}))
		.then((stored) => (cache = stored));
	return loading;
}

function save(stored: Stored): Promise<void> {
	writing = writing.then(async () => {
		await mkdir(DATA_DIR, { recursive: true });
		// Write a temporary file, then swap it in: a crash mid-write can't leave half a file.
		const tmp = `${FILE}.tmp`;
		await writeFile(tmp, JSON.stringify({ v: 1, layouts: stored }));
		await rename(tmp, FILE);
	});
	return writing;
}

/** The signed-in account's layout, or the default if they haven't changed it. */
export async function getLayout(): Promise<Layout & { custom: boolean }> {
	const saved = (await load())[userPrefix()];
	return saved ? { ...saved, custom: true } : { ...defaultLayout(), custom: false };
}

export async function saveLayout(layout: Layout): Promise<void> {
	const stored = await load();
	stored[userPrefix()] = layout;
	await save(stored);
}

/** Back to the default shelves (forgets the saved layout). */
export async function resetLayout(): Promise<void> {
	const stored = await load();
	if (!(userPrefix() in stored)) return;
	delete stored[userPrefix()];
	await save(stored);
}
