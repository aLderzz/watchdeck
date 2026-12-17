/**
 * Signing in to Trakt (Trakt integration, session 2).
 *
 * Watchdeck uses Trakt's "device code" sign-in, made for TVs and media
 * centres: the server asks Trakt for a short code, you type it at Trakt's
 * activate page on any phone or computer, and the server keeps asking Trakt
 * until you've approved. It needs no redirect back to Watchdeck, so it works
 * on a plain-HTTP home network address, and no client secret (Trakt has
 * deprecated those for apps like this one). Docs:
 * https://developer.trakt.tv/docs/authentication-oauth
 *
 * Every sign-in route is on auth.trakt.tv (required from 1 February 2027).
 */
import * as env from '$app/env/private';
import { ApiError, errorFromStatus, safeFetch } from '../../errors';
import { deleteSignIn, getSignIn, putSignIn, type TraktSignIn } from './signins';

export const SERVICE = 'Trakt';
const AUTH_URL = 'https://auth.trakt.tv';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Refresh when less than this is left (tokens last 7 days). */
const REFRESH_BEFORE_MS = DAY_MS;

/** The built-in Trakt app's client ID, if this server has one. */
export function builtInClientId(): string | null {
	return env.TRAKT_CLIENT_ID?.trim() || null;
}

/** A client ID someone pasted: Trakt's are 64 hex characters; allow some slack. */
export const isClientId = (value: string) => /^[A-Za-z0-9_-]{16,128}$/.test(value);

async function postJson(path: string, body: unknown): Promise<Response> {
	return safeFetch(SERVICE, new URL(path, AUTH_URL), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(body)
	});
}

type RawToken = {
	access_token: string;
	refresh_token: string;
	expires_in: number;
	created_at: number;
};

const expiresAt = (t: RawToken) => (t.created_at * 1000 || Date.now()) + t.expires_in * 1000;

// ---------------------------------------------------------------------------
// Device code
// ---------------------------------------------------------------------------

export type DeviceCode = {
	deviceCode: string;
	userCode: string;
	verificationUrl: string;
	/** Seconds until the code stops working. */
	expiresIn: number;
	/** Seconds Trakt wants between checks. */
	interval: number;
};

export async function startDeviceSignIn(clientId: string): Promise<DeviceCode> {
	const res = await postJson('/oauth/device/code', { client_id: clientId });
	if (!res.ok) throw errorFromStatus(SERVICE, res.status);
	const raw = (await res.json()) as {
		device_code: string;
		user_code: string;
		verification_url: string;
		expires_in: number;
		interval: number;
	};
	return {
		deviceCode: raw.device_code,
		userCode: raw.user_code,
		// Trakt asks apps to show the URL it sends rather than a fixed one.
		verificationUrl: raw.verification_url,
		expiresIn: raw.expires_in,
		interval: raw.interval
	};
}

export type PollResult =
	| { state: 'pending' }
	| { state: 'slow-down' }
	| { state: 'approved'; accessToken: string; refreshToken: string; expiresAt: number }
	| { state: 'expired' | 'denied' | 'used' };

/** Ask Trakt once whether the person has approved the code yet. */
export async function pollDeviceSignIn(clientId: string, deviceCode: string): Promise<PollResult> {
	const res = await postJson('/oauth/device/token', { code: deviceCode, client_id: clientId });
	switch (res.status) {
		case 200: {
			const token = (await res.json()) as RawToken;
			return {
				state: 'approved',
				accessToken: token.access_token,
				refreshToken: token.refresh_token,
				expiresAt: expiresAt(token)
			};
		}
		case 400:
			return { state: 'pending' };
		case 429:
			return { state: 'slow-down' };
		case 404:
		case 410:
			return { state: 'expired' };
		case 409:
			return { state: 'used' };
		case 418:
			return { state: 'denied' };
		default:
			throw errorFromStatus(SERVICE, res.status);
	}
}

// ---------------------------------------------------------------------------
// Keeping a sign-in working
// ---------------------------------------------------------------------------

/** One refresh at a time per sign-in: a second refresh would use a dead token. */
const refreshing = new Map<string, Promise<TraktSignIn>>();

const signedOut = () =>
	new ApiError(SERVICE, 'unauthorized', 'Your Trakt sign-in has ended. Sign in again.');

async function refresh(sid: string, signIn: TraktSignIn): Promise<TraktSignIn> {
	const res = await postJson('/oauth/token', {
		refresh_token: signIn.refreshToken,
		client_id: signIn.clientId,
		grant_type: 'refresh_token'
	});
	if (res.status === 400 || res.status === 401) {
		// invalid_grant: revoked on Trakt, or an old token. Nothing to retry with.
		await deleteSignIn(sid);
		throw signedOut();
	}
	if (!res.ok) throw errorFromStatus(SERVICE, res.status);
	const token = (await res.json()) as RawToken;
	const next: TraktSignIn = {
		...signIn,
		accessToken: token.access_token,
		refreshToken: token.refresh_token,
		expiresAt: expiresAt(token)
	};
	await putSignIn(sid, next);
	return next;
}

/**
 * The sign-in with a working access token, refreshing it first when it has
 * less than a day left (or always, with `force`, after Trakt said 401).
 */
export async function activeSignIn(sid: string, force = false): Promise<TraktSignIn> {
	const signIn = await getSignIn(sid);
	if (!signIn) throw signedOut();
	if (!force && signIn.expiresAt - Date.now() > REFRESH_BEFORE_MS) return signIn;

	let job = refreshing.get(sid);
	if (!job) {
		job = refresh(sid, signIn).finally(() => refreshing.delete(sid));
		refreshing.set(sid, job);
	}
	return job;
}

/** Sign out: cancel the token with Trakt (best effort), then forget it here. */
export async function endSignIn(sid: string): Promise<void> {
	const signIn = await getSignIn(sid);
	if (signIn) {
		await postJson('/oauth/revoke', {
			token: signIn.accessToken,
			client_id: signIn.clientId
		}).catch(() => {
			// Trakt unreachable: the token still dies by itself within 7 days.
		});
	}
	await deleteSignIn(sid);
}
