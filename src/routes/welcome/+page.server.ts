import { fail, redirect } from '@sveltejs/kit';
import { ApiError } from '#lib/server/errors.ts';
import { fetchAccount } from '#lib/server/providers/mdblist/client.ts';
import { safePath, sessionsReady, writeSession } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const to = safePath(url.searchParams.get('to'));
	if (locals.user) redirect(303, to);
	return {
		to,
		ready: sessionsReady()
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
	}
};
