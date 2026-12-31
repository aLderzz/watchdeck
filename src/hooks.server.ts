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
	readTheme,
	runAs,
	SESSION_COOKIE
} from '#lib/server/session.ts';
import { getSignIn } from '#lib/server/providers/trakt/signins.ts';
import { startWaiting } from '#lib/server/edit.ts';
import { checkForChanges } from '#lib/server/freshness.ts';
import { startWatcher } from '#lib/server/watcher.ts';
import { warmDiscover } from '#lib/server/warm.ts';
import { themeColourTags } from '#lib/theme.ts';

// Changes left over from before a restart ("I've watched this"): pick them up again.
startWaiting();
// And keep an eye on this box's Kodi, if the missed-watch check is on.
startWatcher();

/** Pages a signed-out visitor may open (/welcome/trakt: Trakt sign-in checks). */
const isPublic = (path: string) => path === '/welcome' || path === '/welcome/trakt';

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
	// Light or dark goes on <html> here, so the first paint is already right (black
	// glass look). Read while rendering, after a form may have changed it.
	const render = () =>
		resolve(event, {
			transformPageChunk: ({ html }) => {
				const theme = readTheme(event.cookies);
				return html
					.replace('%watchdeck.theme%', theme)
					.replace('%watchdeck.colours%', themeColourTags(theme));
			}
		});
	allowPlainHttpCookies(event);
	let session = readSession(event.cookies);
	// Trakt integration: a Trakt cookie only points at a sign-in saved on the
	// server. If that's gone (signed out elsewhere, or Trakt ended it), so is
	// this session.
	if (session?.cred.kind === 'trakt' && !(await getSignIn(session.cred.sid))) session = null;
	// An unreadable, old-style or ended cookie: drop it.
	if (!session && event.cookies.get(SESSION_COOKIE)) clearSession(event.cookies);

	const region = readRegion(event.cookies, event.request.headers.get('accept-language'));
	event.locals.user = session
		? {
				name: session.name,
				region,
				service: session.cred.kind === 'trakt' ? 'Trakt' : 'MDBList'
			}
		: null;

	const path = event.url.pathname;
	if (!session) {
		if (isPublic(path)) return render();
		if (path.startsWith('/api/')) return json({ message: 'Signed out' }, { status: 401 });
		const to = path === '/' ? '' : `?to=${encodeURIComponent(path + event.url.search)}`;
		return new Response(null, { status: 303, headers: { location: `/welcome${to}` } });
	}

	const { uid, name, cred } = session;
	const viewer = { uid, name, cred, region };
	// Page loads only (not the API calls the Now playing bar polls).
	const pageLoad = event.request.method === 'GET' && !path.startsWith('/api/');
	if (pageLoad) warmDiscover(viewer);
	return runAs(viewer, async () => {
		// The change check (0.9.0): before a page loads, refetch whatever changed
		// in your library (one tracker request at most every 5 minutes).
		if (pageLoad) await checkForChanges();
		return render();
	});
};
