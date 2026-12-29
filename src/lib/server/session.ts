/**
 * Who is signed in (Phase 7: bring your own MDBList).
 *
 * Each visitor's MDBList API key is encrypted with SESSION_SECRET and kept in their own
 * httpOnly cookie. The server stores no keys and has no database: it decrypts
 * the cookie on each request.
 *
 * hooks.server.ts runs every request inside `runAs(viewer, ...)`, so code deep
 * in the MDBList client can ask `viewer()` whose request it is (Node's
 * AsyncLocalStorage carries it through awaits and timers) instead of passing
 * the user through every function.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import * as env from '$app/env/private';
import { DEFAULT_THEME, isTheme, type Theme } from '#lib/theme.ts';
import { ApiError } from './errors';

/**
 * How this person signs in, which also picks their tracking provider
 * (providers/index.ts):
 * - `key`: a pasted MDBList API key, kept in the cookie. ("Sign in with
 *   MDBList", OAuth, was removed before going public.)
 * - `trakt` (Trakt integration): a random id of a Trakt sign-in saved on the
 *   server (providers/trakt/signins.ts). Trakt's tokens change every time they
 *   refresh, so they can't live in each browser's cookie: one phone refreshing
 *   would sign the others out.
 */
export type Credential = { kind: 'key'; key: string } | { kind: 'trakt'; sid: string };

export type MdblistCredential = Extract<Credential, { kind: 'key' }>;

/** What the session cookie holds. */
export type Session = { v: 1; uid: number; name: string; cred: Credential };

/** The person a request is for. */
export type Viewer = { uid: number; name: string; cred: Credential; region: string };

export const SESSION_COOKIE = 'watchdeck_session';
export const REGION_COOKIE = 'watchdeck_region';
export const DEFAULT_REGION = 'GB';
const YEAR_S = 365 * 24 * 60 * 60;

// ---------------------------------------------------------------------------
// Current viewer
// ---------------------------------------------------------------------------

const store = new AsyncLocalStorage<Viewer>();

export function runAs<T>(viewer: Viewer, fn: () => T): T {
	return store.run(viewer, fn);
}

/** The signed-in person for this request; throws if nobody is. */
export function viewer(): Viewer {
	const v = store.getStore();
	if (!v) throw new ApiError('Watchdeck', 'unauthorized', 'Not signed in.');
	return v;
}

/** Streaming region for this request (certificates, providers, charts). */
export function region(): string {
	return store.getStore()?.region ?? DEFAULT_REGION;
}

/**
 * Cache-key prefix that keeps one person's data apart from everyone else's.
 * Trakt and MDBList number their accounts separately, so Trakt accounts get
 * their own letter (Trakt integration).
 */
export function userPrefix(): string {
	const { uid, cred } = viewer();
	return `${cred.kind === 'trakt' ? 't' : 'u'}${uid}:`;
}

// ---------------------------------------------------------------------------
// Encrypted cookies (AES-256-GCM: tampering makes decryption fail)
// ---------------------------------------------------------------------------

export function sessionsReady(): boolean {
	return Boolean(env.SESSION_SECRET?.trim());
}

function cookieKey(): Buffer {
	const secret = env.SESSION_SECRET?.trim();
	if (!secret) throw new Error('SESSION_SECRET is not set in .env.');
	return createHash('sha256').update(secret).digest();
}

/** Encrypt any JSON value to a cookie-safe string. */
export function seal(value: unknown): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', cookieKey(), iv);
	const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

/** Decrypt a sealed string; null if missing, tampered with, or sealed under another secret. */
export function unseal<T>(text: string | undefined): T | null {
	if (!text || !sessionsReady()) return null;
	try {
		const raw = Buffer.from(text, 'base64url');
		const decipher = createDecipheriv('aes-256-gcm', cookieKey(), raw.subarray(0, 12));
		decipher.setAuthTag(raw.subarray(12, 28));
		const json = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
		return JSON.parse(json.toString('utf8')) as T;
	} catch {
		return null;
	}
}

/**
 * Cookie options: httpOnly (page scripts can't read it). Secure is left to
 * SvelteKit, except over plain HTTP (see hooks.server.ts).
 */
const cookieOptions = { path: '/', httpOnly: true, sameSite: 'lax', maxAge: YEAR_S } as const;

export function readSession(cookies: Cookies): Session | null {
	const session = unseal<Session>(cookies.get(SESSION_COOKIE));
	// A cookie from the old "Sign in with MDBList" holds tokens, not a key:
	// treat it as signed out, so that person pastes their key once.
	if (session?.v !== 1) return null;
	const cred = session.cred;
	const ok =
		(cred?.kind === 'key' && typeof cred.key === 'string') ||
		(cred?.kind === 'trakt' && typeof cred.sid === 'string');
	return ok ? session : null;
}

export function writeSession(cookies: Cookies, session: Session): void {
	cookies.set(SESSION_COOKIE, seal(session), cookieOptions);
}

export function clearSession(cookies: Cookies): void {
	cookies.delete(SESSION_COOKIE, { path: '/' });
}

// ---------------------------------------------------------------------------
// Region
// ---------------------------------------------------------------------------

const isRegion = (value: string | undefined): value is string =>
	value !== undefined && /^[A-Z]{2}$/.test(value);

/** From the cookie, else a guess from the browser language (en-GB → GB). */
export function readRegion(cookies: Cookies, acceptLanguage: string | null): string {
	const saved = cookies.get(REGION_COOKIE);
	if (isRegion(saved)) return saved;
	const guess = /^[a-z]{2,3}-([A-Za-z]{2})\b/.exec(acceptLanguage ?? '')?.[1]?.toUpperCase();
	return isRegion(guess) ? guess : DEFAULT_REGION;
}

export function writeRegion(cookies: Cookies, value: string): void {
	if (isRegion(value)) cookies.set(REGION_COOKIE, value, cookieOptions);
}

// ---------------------------------------------------------------------------
// Spoiler blur (0.7.0): per device, like the region. Off unless set.
// ---------------------------------------------------------------------------

export const SPOILER_COOKIE = 'watchdeck_spoilers';

/** True when stills and synopses of unwatched episodes should be blurred. */
export function readHideSpoilers(cookies: Cookies): boolean {
	return cookies.get(SPOILER_COOKIE) === 'hide';
}

export function writeHideSpoilers(cookies: Cookies, hide: boolean): void {
	if (hide) cookies.set(SPOILER_COOKIE, 'hide', cookieOptions);
	else cookies.delete(SPOILER_COOKIE, { path: '/' });
}

// ---------------------------------------------------------------------------
// Light or dark (black glass look): per device, like the region.
// ---------------------------------------------------------------------------

export const THEME_COOKIE = 'watchdeck_theme';

export function readTheme(cookies: Cookies): Theme {
	const saved = cookies.get(THEME_COOKIE);
	return isTheme(saved) ? saved : DEFAULT_THEME;
}

export function writeTheme(cookies: Cookies, theme: Theme): void {
	cookies.set(THEME_COOKIE, theme, cookieOptions);
}

// ---------------------------------------------------------------------------
// Redirect targets
// ---------------------------------------------------------------------------

/** Only same-site paths ("/up-next", not "//evil.com" or "https://…"). */
export function safePath(to: string | null | undefined): string {
	return to && to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/\\') ? to : '/';
}
