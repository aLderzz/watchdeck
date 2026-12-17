/**
 * MDBList API client (server-only).
 * Docs: https://api.mdblist.com — auth is the signed-in person's own API key,
 * sent as an `apikey` query parameter (Phase 7).
 * Free tier: 1,000 requests/day per account; personal-use results may be
 * cached up to 7 days.
 */
import { cached, DAY, MINUTE } from './cache';
import { cachedOnDisk } from './disk-cache';
import type { TitleRatings } from '#lib/ratings.ts';
import { ApiError, errorFromStatus, safeFetch } from './errors';
import { runAs, userPrefix, viewer, type Credential } from './session';

export const SERVICE = 'MDBList';
const BASE_URL = 'https://api.mdblist.com';

export type RateLimit = {
	limit: number | null;
	remaining: number | null;
	/** ISO time the daily counter resets (midnight UTC). */
	resetsAt: string | null;
};

/** Add the current viewer's credential to a request. */
function authorise(url: URL, headers: Record<string, string>): Record<string, string> {
	const { cred } = viewer();
	url.searchParams.set('apikey', cred.key);
	return headers;
}

function toNumber(value: string | null): number | null {
	if (value === null || value === '') return null;
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

function readRateLimit(headers: Headers): RateLimit {
	const reset = toNumber(headers.get('x-ratelimit-reset'));
	return {
		limit: toNumber(headers.get('x-ratelimit-limit')),
		remaining: toNumber(headers.get('x-ratelimit-remaining')),
		resetsAt: reset === null ? null : new Date(reset * 1000).toISOString()
	};
}

/**
 * At most this many MDBList requests run at once. A page like Discover needs
 * ~25 calls, and firing them all together makes MDBList answer 503.
 */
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

/** Most recent rate-limit counters seen for each account (limits are per account). */
const lastKnownByUser = new Map<number, RateLimit>();

function remember(rateLimit: RateLimit): void {
	if (rateLimit.remaining !== null) lastKnownByUser.set(viewer().uid, rateLimit);
}

/**
 * Read from an MDBList endpoint. Returns parsed JSON plus the rate-limit headers.
 * With `body` it POSTs JSON instead: used only for read-style batch lookups
 * (e.g. resolving many ids at once), never to change account data.
 */
export async function get<T>(
	path: string,
	params: Record<string, string> = {},
	body?: unknown
): Promise<{ data: T; rateLimit: RateLimit }> {
	const url = new URL(path, BASE_URL);
	for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);

	const init: RequestInit =
		body === undefined
			? { headers: authorise(url, { Accept: 'application/json' }) }
			: {
					method: 'POST',
					headers: authorise(url, {
						Accept: 'application/json',
						'Content-Type': 'application/json'
					}),
					body: JSON.stringify(body)
				};

	let res = await limited(() => safeFetch(SERVICE, url, init));
	// MDBList sometimes answers 502/503 when busy: wait a moment and try once more.
	if (res.status === 502 || res.status === 503) {
		await new Promise((r) => setTimeout(r, 750));
		res = await limited(() => safeFetch(SERVICE, url, init));
	}
	if (!res.ok) throw errorFromStatus(SERVICE, res.status);

	const rateLimit = readRateLimit(res.headers);
	remember(rateLimit);
	return { data: (await res.json()) as T, rateLimit };
}

/**
 * A write (Phase 6 editing): POST/PUT/DELETE with an optional JSON body.
 * Never retried automatically, so a slow success can't be applied twice
 * (e.g. recording the same play two times).
 */
export async function send<T = unknown>(
	method: 'POST' | 'PUT' | 'DELETE',
	path: string,
	body?: unknown
): Promise<T | null> {
	const url = new URL(path, BASE_URL);
	const headers = authorise(url, {
		Accept: 'application/json',
		'Content-Type': 'application/json'
	});
	const res = await limited(() =>
		safeFetch(SERVICE, url, {
			method,
			headers,
			body: body === undefined ? undefined : JSON.stringify(body)
		})
	);
	if (!res.ok) throw errorFromStatus(SERVICE, res.status);
	remember(readRateLimit(res.headers));
	const text = await res.text();
	return text ? (JSON.parse(text) as T) : null;
}

/** Account info from GET /user (only the fields we use). */
export type MdblistUser = {
	user_id?: number;
	username: string;
	plan: string;
	is_supporter: boolean;
	limits?: { lists?: number; lists_items?: number };
	rate_limit?: number;
	rate_limit_remaining?: number;
	/** Unix seconds. */
	rate_limit_reset?: number;
};

export function getUser() {
	// Short TTL: the request counters are the point of this call.
	return cached(`${userPrefix()}mdblist:user`, MINUTE, async () => {
		const { data, rateLimit } = await get<MdblistUser>('/user');
		// Pick fields explicitly: the full response includes tokens we never want on a page.
		const user: MdblistUser = {
			username: data.username,
			plan: data.plan,
			is_supporter: data.is_supporter,
			limits: { lists: data.limits?.lists, lists_items: data.limits?.lists_items }
		};
		// /user doesn't always send the X-RateLimit headers, but its body has the same numbers.
		const fromBody: RateLimit = {
			limit: data.rate_limit ?? null,
			remaining: data.rate_limit_remaining ?? null,
			resetsAt: data.rate_limit_reset ? new Date(data.rate_limit_reset * 1000).toISOString() : null
		};
		const merged: RateLimit = {
			limit: rateLimit.limit ?? fromBody.limit,
			remaining: rateLimit.remaining ?? fromBody.remaining,
			resetsAt: rateLimit.resetsAt ?? fromBody.resetsAt
		};
		remember(merged);
		return { user, rateLimit: merged };
	});
}

/**
 * Check a credential before signing someone in: returns their MDBList id and
 * username, or throws (e.g. 'unauthorized' for a wrong key).
 */
export async function fetchAccount(cred: Credential): Promise<{ uid: number; name: string }> {
	const { data } = await runAs({ uid: 0, name: '', cred, region: '' }, () =>
		get<MdblistUser>('/user')
	);
	if (typeof data.user_id !== 'number') {
		throw new ApiError(SERVICE, 'http', 'MDBList did not return an account id.');
	}
	return { uid: data.user_id, name: data.username };
}

// ---------------------------------------------------------------------------
// Ratings
// ---------------------------------------------------------------------------

/**
 * Stop fetching ratings once fewer than this many requests are left today,
 * keeping the rest for watch tracking and lists.
 */
export const RATINGS_RESERVE = 200;

type RawTitle = {
	score: number | null;
	ratings?: { source: string; value: number | null; votes: number | null }[];
};

/** True if the reserve is reached and the daily counter hasn't reset yet. */
function inReserve(): boolean {
	const lastKnown = lastKnownByUser.get(viewer().uid);
	if (!lastKnown || lastKnown.remaining === null) return false;
	const resetPassed = lastKnown.resetsAt !== null && Date.parse(lastKnown.resetsAt) <= Date.now();
	return !resetPassed && lastKnown.remaining < RATINGS_RESERVE;
}

/**
 * Ratings from every source MDBList knows (IMDb, RT, Metacritic, Letterboxd…),
 * by TMDB id. Detail pages only: one request per title, cached on disk for
 * 7 days (the maximum MDBList allows for personal use).
 */
export const RATINGS_STORE = 'mdblist-ratings';
export const RATINGS_TTL = 7 * DAY;

export function getRatings(type: 'movie' | 'show', tmdbId: number): Promise<TitleRatings> {
	return cachedOnDisk(RATINGS_STORE, `${type}:${tmdbId}`, RATINGS_TTL, async () => {
		if (inReserve()) {
			throw new ApiError(
				SERVICE,
				'rate_limited',
				`Ratings paused: fewer than ${RATINGS_RESERVE} MDBList requests left today, kept for lists.`
			);
		}
		const { data } = await get<RawTitle>(`/tmdb/${type}/${tmdbId}`);
		return {
			score: data.score && data.score > 0 ? data.score : null,
			ratings: (data.ratings ?? [])
				.filter((r) => r.value !== null)
				.map((r) => ({ source: r.source, value: r.value as number, votes: r.votes }))
		};
	});
}
