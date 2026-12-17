/**
 * Runs on every request (Phase 7): works out who is signed in and sends
 * signed-out visitors to /welcome.
 */
import { json } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import {
	clearSession,
	readRegion,
	readSession,
	runAs,
	SESSION_COOKIE
} from '#lib/server/session.ts';
import { warmDiscover } from '#lib/server/warm.ts';

/** Pages a signed-out visitor may open. */
const isPublic = (path: string) => path === '/welcome';

/**
 * Kodi add-on (Phase 13): on the box, Watchdeck is served over plain
 * http://<box IP> on the home network. SvelteKit marks cookies Secure by
 * default everywhere except http://localhost, and a phone throws away a Secure
 * cookie that arrives over plain HTTP, so sign-in would never stick. When the
 * page itself is plain HTTP we turn Secure off; over HTTPS nothing changes.
 * `cookies.delete` goes through `set`, so deleting is covered too.
 */
function allowPlainHttpCookies(event: Parameters<Handle>[0]['event']) {
	if (event.url.protocol !== 'http:') return;
	const set = event.cookies.set.bind(event.cookies);
	event.cookies.set = (name, value, options) => set(name, value, { secure: false, ...options });
}

export const handle: Handle = async ({ event, resolve }) => {
	allowPlainHttpCookies(event);
	const session = readSession(event.cookies);
	// An unreadable or old-style cookie: drop it.
	if (!session && event.cookies.get(SESSION_COOKIE)) clearSession(event.cookies);

	const region = readRegion(event.cookies, event.request.headers.get('accept-language'));
	event.locals.user = session ? { name: session.name, region } : null;

	const path = event.url.pathname;
	if (!session) {
		if (isPublic(path)) return resolve(event);
		if (path.startsWith('/api/')) return json({ message: 'Signed out' }, { status: 401 });
		const to = path === '/' ? '' : `?to=${encodeURIComponent(path + event.url.search)}`;
		return new Response(null, { status: 303, headers: { location: `/welcome${to}` } });
	}

	const { uid, name, cred } = session;
	const viewer = { uid, name, cred, region };
	// Page loads only (not the API calls the Now playing bar polls).
	if (event.request.method === 'GET' && !path.startsWith('/api/')) warmDiscover(viewer);
	return runAs(viewer, () => resolve(event));
};
