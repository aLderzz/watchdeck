/**
 * The "Sign in with Trakt" steps behind the Welcome page (Trakt integration,
 * session 2).
 *
 * 1. `beginTraktSignIn` asks Trakt for a code and remembers it here, under a
 *    random id that goes into a short-lived cookie on the browser that asked.
 * 2. The page shows the code and calls `checkTraktSignIn` every few seconds.
 *    Only the browser holding that cookie can finish the sign-in, so someone
 *    else on the network can't pick up your approval.
 * 3. Once you approve on Trakt, the tokens are saved on the box (signins.ts)
 *    and the browser gets a normal Watchdeck session cookie.
 *
 * Waiting codes live in memory: a restart just means pressing the button again.
 */
import { randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { seal, unseal, writeSession } from '../../session';
import { accountOf, fetchSettings } from './account';
import { builtInClientId, isClientId, pollDeviceSignIn, startDeviceSignIn } from './auth';
import { newSignInId, putSignIn } from './signins';

const PENDING_COOKIE = 'watchdeck_trakt_pending';

type Pending = {
	clientId: string;
	ownApp: boolean;
	deviceCode: string;
	expiresAt: number;
	/** Trakt's polling interval, in ms; grows if Trakt says to slow down. */
	intervalMs: number;
	nextCheckAt: number;
	/** Where to go once signed in. */
	to: string;
};

const pending = new Map<string, Pending>();

/** Forget codes that have run out, so the map can't grow forever. */
function sweep(now = Date.now()) {
	for (const [id, p] of pending) if (p.expiresAt <= now) pending.delete(id);
}

export type BeginResult =
	| { ok: true; userCode: string; verificationUrl: string; expiresIn: number; interval: number }
	| { ok: false; message: string };

export async function beginTraktSignIn(
	cookies: Cookies,
	ownClientId: string,
	to: string
): Promise<BeginResult> {
	const own = ownClientId.trim();
	if (own && !isClientId(own)) {
		return { ok: false, message: 'That doesn’t look like a Trakt client ID.' };
	}
	const clientId = own || builtInClientId();
	if (!clientId) {
		return {
			ok: false,
			message:
				'This Watchdeck has no built-in Trakt app. Paste your own app’s client ID under “Use your own Trakt app”.'
		};
	}

	const code = await startDeviceSignIn(clientId);
	sweep();
	const id = randomBytes(18).toString('base64url');
	const now = Date.now();
	pending.set(id, {
		clientId,
		ownApp: Boolean(own),
		deviceCode: code.deviceCode,
		expiresAt: now + code.expiresIn * 1000,
		intervalMs: code.interval * 1000,
		nextCheckAt: now + code.interval * 1000,
		to
	});
	cookies.set(PENDING_COOKIE, seal({ id }), {
		path: '/welcome',
		httpOnly: true,
		sameSite: 'strict',
		maxAge: code.expiresIn
	});
	return {
		ok: true,
		userCode: code.userCode,
		verificationUrl: code.verificationUrl,
		expiresIn: code.expiresIn,
		interval: code.interval
	};
}

export type CheckResult =
	| { state: 'waiting'; retryIn: number }
	| { state: 'done'; to: string }
	| { state: 'failed'; message: string };

const failed = (message: string): CheckResult => ({ state: 'failed', message });

export async function checkTraktSignIn(cookies: Cookies): Promise<CheckResult> {
	const id = unseal<{ id: string }>(cookies.get(PENDING_COOKIE))?.id;
	const p = id ? pending.get(id) : undefined;
	const now = Date.now();
	if (!id || !p || p.expiresAt <= now) {
		if (id) pending.delete(id);
		return failed('The code ran out. Press “Sign in with Trakt” for a new one.');
	}
	// Asking Trakt more often than it allows gets the app slowed down.
	if (now < p.nextCheckAt) return { state: 'waiting', retryIn: p.nextCheckAt - now };

	const result = await pollDeviceSignIn(p.clientId, p.deviceCode);
	if (result.state === 'pending' || result.state === 'slow-down') {
		if (result.state === 'slow-down') p.intervalMs += 1000;
		p.nextCheckAt = Date.now() + p.intervalMs;
		return { state: 'waiting', retryIn: p.intervalMs };
	}

	pending.delete(id);
	cookies.delete(PENDING_COOKIE, { path: '/welcome' });
	if (result.state === 'denied') return failed('Sign-in was declined on Trakt.');
	if (result.state !== 'approved') {
		return failed('That code can’t be used any more. Press “Sign in with Trakt” to try again.');
	}

	const account = accountOf(await fetchSettings(p.clientId, result.accessToken));
	const sid = newSignInId();
	await putSignIn(sid, {
		clientId: p.clientId,
		ownApp: p.ownApp,
		accessToken: result.accessToken,
		refreshToken: result.refreshToken,
		expiresAt: result.expiresAt,
		uid: account.uid,
		name: account.name,
		createdAt: new Date().toISOString()
	});
	writeSession(cookies, {
		v: 1,
		uid: account.uid,
		name: account.name,
		cred: { kind: 'trakt', sid }
	});
	return { state: 'done', to: p.to };
}
