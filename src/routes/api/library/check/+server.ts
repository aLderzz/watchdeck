/**
 * POST /api/library/check {}: run the change check now (0.9.0). Pull-to-refresh
 * calls this before reloading, so anything that changed in your library shows
 * at once. It costs one tracker request; Settings › Resync refetches everything.
 */
import { json } from '@sveltejs/kit';
import { checkForChanges } from '#lib/server/freshness.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	// JSON only, so a form on another site can't trigger it.
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Send JSON.' }, { status: 415 });
	}
	await checkForChanges(true);
	return json({ ok: true });
};
