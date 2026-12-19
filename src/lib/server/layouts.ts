/**
 * Saved Discover and Home layouts, one of each per account (customisable
 * Discover, 0.6.0; Home added in 0.10.0).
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
import { defaultLayoutFor, parseLayout, type Layout, type LayoutPage } from '#lib/shelves.ts';
import { DATA_DIR } from './data-dir';
import { userPrefix } from './session';

// Home's layouts joined this file in 0.10.0; the name stays so existing boxes keep theirs.
const FILE = path.join(DATA_DIR, 'discover-layouts.json');

/**
 * Layouts by page, then by account. The file keeps Discover's under
 * `layouts`, as it did before Home could be changed, and Home's under
 * `home`, so a file written by 0.6.0 still reads the same.
 */
type Stored = Record<LayoutPage, Record<string, Layout>>;

let cache: Stored | null = null;
let loading: Promise<Stored> | null = null;
/** Writes run one after another, so two quick saves can't overwrite each other. */
let writing: Promise<void> = Promise.resolve();

function load(): Promise<Stored> {
	if (cache) return Promise.resolve(cache);
	loading ??= readFile(FILE, 'utf8')
		.then((text) => {
			const raw = JSON.parse(text) as {
				layouts?: Record<string, unknown>;
				home?: Record<string, unknown>;
			};
			const stored: Stored = { discover: {}, home: {} };
			// Check each saved layout again: a bad one falls back to the default.
			for (const [page, saved] of [
				['discover', raw.layouts],
				['home', raw.home]
			] as const) {
				for (const [account, layout] of Object.entries(saved ?? {})) {
					const parsed = parseLayout(layout, page);
					if (typeof parsed !== 'string') stored[page][account] = parsed;
				}
			}
			return stored;
		})
		// No file yet (nobody has changed their layout): everyone has the default.
		.catch((): Stored => ({ discover: {}, home: {} }))
		.then((stored) => (cache = stored));
	return loading;
}

function save(stored: Stored): Promise<void> {
	writing = writing.then(async () => {
		await mkdir(DATA_DIR, { recursive: true });
		// Write a temporary file, then swap it in: a crash mid-write can't leave half a file.
		const tmp = `${FILE}.tmp`;
		await writeFile(tmp, JSON.stringify({ v: 1, layouts: stored.discover, home: stored.home }));
		await rename(tmp, FILE);
	});
	return writing;
}

/** The signed-in account's layout, or the default if they haven't changed it. */
export async function getLayout(
	page: LayoutPage = 'discover'
): Promise<Layout & { custom: boolean }> {
	const saved = (await load())[page][userPrefix()];
	return saved ? { ...saved, custom: true } : { ...defaultLayoutFor(page), custom: false };
}

export async function saveLayout(layout: Layout, page: LayoutPage = 'discover'): Promise<void> {
	const stored = await load();
	stored[page][userPrefix()] = layout;
	await save(stored);
}

/** Back to the default shelves (forgets the saved layout). */
export async function resetLayout(page: LayoutPage = 'discover'): Promise<void> {
	const stored = await load();
	if (!(userPrefix() in stored[page])) return;
	delete stored[page][userPrefix()];
	await save(stored);
}
