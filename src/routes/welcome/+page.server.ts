import { fail, redirect } from '@sveltejs/kit';
import { ApiError } from '#lib/server/errors.ts';
import { fetchAccount } from '#lib/server/providers/mdblist/client.ts';
import { builtInClientId } from '#lib/server/providers/trakt/auth.ts';
import { beginTraktSignIn } from '#lib/server/providers/trakt/device.ts';
import { safePath, sessionsReady, writeSession } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const to = safePath(url.searchParams.get('to'));
	if (locals.user) redirect(303, to);
	return {
		to,
		ready: sessionsReady(),
		// Without a built-in Trakt app, the page opens "Use your own Trakt app".
		traktBuiltIn: builtInClientId() !== null
	};
};

export const actions: Actions = {
	/** Sign in by pasting an MDBList API key: check it works, then keep it in the cookie. */
	key: async ({ request, cookies }) => {
		if (!sessionsReady()) return fail(503, { message: 'SESSION_SECRET is not set on the server.' });
		const form = await request.formData();
		const text = (name: string) => {
			const value = form.get(name);
			return typeof value === 'string' ? value.trim() : '';
		};
		const key = text('key');
		const to = safePath(text('to'));
		if (!/^[A-Za-z0-9_-]{8,128}$/.test(key)) {
			return fail(400, { message: 'That doesn’t look like an MDBList API key.' });
		}
		try {
			const cred = { kind: 'key' as const, key };
			const account = await fetchAccount(cred);
			writeSession(cookies, { v: 1, uid: account.uid, name: account.name, cred });
		} catch (err) {
			const message =
				err instanceof ApiError && err.kind === 'unauthorized'
					? 'MDBList didn’t accept that key. Check it and try again.'
					: 'Couldn’t reach MDBList to check the key. Try again in a moment.';
			return fail(400, { message });
		}
		redirect(303, to);
	},

	/**
	 * Trakt integration: start "Sign in with Trakt". Returns the code to show;
	 * the page then checks /welcome/trakt until it's approved.
	 */
	trakt: async ({ request, cookies }) => {
		if (!sessionsReady()) {
			return fail(503, { trakt: true, message: 'SESSION_SECRET is not set on the server.' });
		}
		const form = await request.formData();
		const text = (name: string) => {
			const value = form.get(name);
			return typeof value === 'string' ? value.trim() : '';
		};
		try {
			const result = await beginTraktSignIn(cookies, text('clientId'), safePath(text('to')));
			if (!result.ok) return fail(400, { trakt: true, message: result.message });
			return { trakt: true, code: result };
		} catch (err) {
			const message =
				err instanceof ApiError && err.kind === 'unauthorized'
					? 'Trakt didn’t accept that client ID.'
					: 'Couldn’t reach Trakt. Try again in a moment.';
			return fail(400, { trakt: true, message });
		}
	}
};
