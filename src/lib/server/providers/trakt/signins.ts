/**
 * Saved Trakt sign-ins (Trakt integration, session 2).
 *
 * Why on the server, not in the cookie like an MDBList key: Trakt's access
 * token lasts 7 days, and each refresh replaces the refresh token and makes
 * the old one useless. If every phone kept its own copy in a cookie, the first
 * phone to refresh would sign the others out. So the tokens live here, in one
 * file, and each browser's cookie only holds a random id (`sid`) that points
 * at its sign-in.
 *
 * The file is encrypted with SESSION_SECRET (the same AES-256-GCM `seal` as
 * the cookies), readable only by this user (mode 600), and kept in DATA_DIR,
 * not the cache folder, so clearing caches doesn't sign anyone out. Tokens are
 * never logged.
 */
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from '../../data-dir';
import { seal, unseal } from '../../session';

export type TraktSignIn = {
	/** The Trakt app this sign-in belongs to: the built-in one or the person's own. */
	clientId: string;
	/** True when the person pasted their own app's client ID. */
	ownApp: boolean;
	accessToken: string;
	refreshToken: string;
	/** Unix ms when the access token stops working. */
	expiresAt: number;
	/** Trakt account number (or a stand-in, see account.ts) and username. */
	uid: number;
	name: string;
	createdAt: string;
};

type Stored = Record<string, TraktSignIn>;

const FILE = path.join(DATA_DIR, 'trakt-signins.json');

let cache: Stored | null = null;
let loading: Promise<Stored> | null = null;
/** Writes run one after another, so two quick changes can't overwrite each other. */
let writing: Promise<void> = Promise.resolve();

function load(): Promise<Stored> {
	if (cache) return Promise.resolve(cache);
	loading ??= readFile(FILE, 'utf8')
		.then((text) => unseal<Stored>((JSON.parse(text) as { data?: string }).data) ?? {})
		// Missing file, or sealed under another SESSION_SECRET: nobody is signed in.
		.catch(() => ({}))
		.then((stored) => (cache = stored));
	return loading;
}

function save(stored: Stored): Promise<void> {
	writing = writing.then(async () => {
		await mkdir(DATA_DIR, { recursive: true });
		// Write a temporary file, then swap it in: a crash mid-write can't leave half a file.
		const tmp = `${FILE}.tmp`;
		await writeFile(tmp, JSON.stringify({ v: 1, data: seal(stored) }), { mode: 0o600 });
		await rename(tmp, FILE);
	});
	return writing;
}

/** A new random id for a sign-in (what the browser's cookie will hold). */
export function newSignInId(): string {
	return randomBytes(24).toString('base64url');
}

export async function getSignIn(sid: string): Promise<TraktSignIn | null> {
	return (await load())[sid] ?? null;
}

/** This account's newest sign-in, for sending waiting changes with no phone involved. */
export async function latestSignInId(uid: number): Promise<string | null> {
	const mine = Object.entries(await load()).filter(([, s]) => s.uid === uid);
	mine.sort(([, a], [, b]) => b.createdAt.localeCompare(a.createdAt));
	return mine[0]?.[0] ?? null;
}

export async function putSignIn(sid: string, signIn: TraktSignIn): Promise<void> {
	const stored = await load();
	stored[sid] = signIn;
	await save(stored);
}

export async function deleteSignIn(sid: string): Promise<void> {
	const stored = await load();
	if (!(sid in stored)) return;
	delete stored[sid];
	await save(stored);
}
