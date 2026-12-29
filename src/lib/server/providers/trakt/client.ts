/**
 * Trakt API client (Trakt integration, session 2). Server-only.
 * Docs: https://developer.trakt.tv
 *
 * Every request sends Trakt's required headers: the API version, the app's
 * client ID and the signed-in person's access token. Rate limits (free
 * "Standard" apps): 500 reads per 5 minutes and 1 write per second, per
 * person. When Trakt says to slow down (429) we wait as long as it asks, once.
 */
import { ApiError, errorFromStatus, safeFetch } from '../../errors';
import { viewer } from '../../session';
import { activeSignIn, builtInClientId, SERVICE } from './auth';
import type { TraktSignIn } from './signins';

const BASE_URL = 'https://api.trakt.tv';
const USER_AGENT = 'Watchdeck';
/** Longest we'll wait when Trakt asks us to slow down, before giving up. */
const MAX_RETRY_WAIT_MS = 10_000;

/** At most this many Trakt requests at once (Discover fires many together). */
const MAX_CONCURRENT = 4;
let active = 0;
const waiting: (() => void)[] = [];

async function limited<T>(fn: () => Promise<T>): Promise<T> {
	if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
	active++;
	try {
		return await fn();
	} finally {
		active--;
		waiting.shift()?.();
	}
}

/** The current viewer's Trakt sign-in id; throws for MDBList accounts. */
function signInId(): string {
	const { cred } = viewer();
	if (cred.kind !== 'trakt') throw new ApiError(SERVICE, 'unauthorized', 'Not signed in to Trakt.');
	return cred.sid;
}

export function headers(signIn: Pick<TraktSignIn, 'clientId' | 'accessToken'>) {
	return {
		'Content-Type': 'application/json',
		Accept: 'application/json',
		'User-Agent': USER_AGENT,
		'trakt-api-version': '2',
		'trakt-api-key': signIn.clientId,
		Authorization: `Bearer ${signIn.accessToken}`
	};
}

/**
 * Headers for reading Trakt's public data without a Trakt sign-in
 * (customisable Discover, 0.6.0): MDBList accounts can browse and show
 * Trakt's public lists using the built-in Trakt app's client ID alone.
 */
function publicHeaders() {
	const clientId = builtInClientId();
	if (!clientId) {
		throw new ApiError(SERVICE, 'unauthorized', 'Trakt lists need the built-in Trakt app.');
	}
	return {
		'Content-Type': 'application/json',
		Accept: 'application/json',
		'User-Agent': USER_AGENT,
		'trakt-api-version': '2',
		'trakt-api-key': clientId
	};
}

/** Seconds from a Retry-After header, if it's a sensible number. */
function retryAfterMs(res: Response): number | null {
	const seconds = Number(res.headers.get('retry-after'));
	return Number.isFinite(seconds) && seconds >= 0 ? seconds * 1000 : null;
}

/**
 * One request, as the current viewer. A 401 means the token was refused:
 * refresh it and try once more. Reads also retry once after a 429.
 */
async function request(
	method: 'GET' | 'POST' | 'PUT' | 'DELETE',
	url: URL,
	body?: unknown,
	/** A public read: works for any account, signed in to Trakt or not. */
	anyone = false
): Promise<Response> {
	const sid = anyone && viewer().cred.kind !== 'trakt' ? null : signInId();
	const send = async (force = false) => {
		const h = sid === null ? publicHeaders() : headers(await activeSignIn(sid, force));
		return limited(() =>
			safeFetch(SERVICE, url, {
				method,
				headers: h,
				body: body === undefined ? undefined : JSON.stringify(body)
			})
		);
	};

	let res = await send();
	if (res.status === 401 && sid !== null) res = await send(true);
	if (res.status === 429 && method === 'GET') {
		const wait = retryAfterMs(res);
		if (wait !== null && wait <= MAX_RETRY_WAIT_MS) {
			await new Promise((r) => setTimeout(r, wait));
			res = await send();
		}
	}
	// Trakt's own status for "over this account's limit" (free accounts have one per list).
	if (res.status === 420) {
		throw new ApiError(
			SERVICE,
			'http',
			'your Trakt list is full (free accounts have a limit).',
			420
		);
	}
	if (!res.ok) throw errorFromStatus(SERVICE, res.status);
	return res;
}

export type Page = { page: number; pageCount: number };

/** Read from a Trakt endpoint, with the page counters for paged lists. */
export async function get<T>(
	path: string,
	params: Record<string, string> = {},
	anyone = false
): Promise<{ data: T; page: Page | null }> {
	const url = new URL(path, BASE_URL);
	for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
	const res = await request('GET', url, undefined, anyone);
	const page = Number(res.headers.get('x-pagination-page'));
	const pageCount = Number(res.headers.get('x-pagination-page-count'));
	return {
		data: (await res.json()) as T,
		page: page && pageCount ? { page, pageCount } : null
	};
}

/** Trakt takes one write per second per person: when each sign-in may write next. */
const nextWrite = new Map<string, number>();
const WRITE_EVERY_MS = 1_100;

/** Wait for this person's turn, so tapping + on several posters quickly isn't refused. */
async function writeTurn(): Promise<void> {
	const sid = signInId();
	const now = Date.now();
	const at = Math.max(now, nextWrite.get(sid) ?? 0);
	nextWrite.set(sid, at + WRITE_EVERY_MS);
	if (at > now) await new Promise((r) => setTimeout(r, at - now));
}

/** A write. Never retried automatically, so a slow success can't be applied twice. */
export async function send<T = unknown>(
	method: 'POST' | 'PUT' | 'DELETE',
	path: string,
	body?: unknown
): Promise<T | null> {
	await writeTurn();
	const res = await request(method, new URL(path, BASE_URL), body);
	const text = await res.text();
	return text ? (JSON.parse(text) as T) : null;
}

/**
 * Every page of a paged list (100 a page), up to `maxPages`. Trakt sometimes
 * sends placeholder page counts, so we also stop at the first short page.
 */
export async function getAll<T>(
	path: string,
	params: Record<string, string> = {},
	maxPages = 10,
	anyone = false
): Promise<T[]> {
	const out: T[] = [];
	for (let page = 1; page <= maxPages; page++) {
		const { data, page: counters } = await get<T[]>(
			path,
			{ ...params, page: String(page), limit: '100' },
			anyone
		);
		out.push(...data);
		if (data.length < 100 || (counters && page >= counters.pageCount)) break;
	}
	return out;
}
