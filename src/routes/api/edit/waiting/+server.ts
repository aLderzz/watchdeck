import { json } from '@sveltejs/kit';
import { forgetWaiting, sendWaiting } from '#lib/server/edit.ts';
import { waitingSummary } from '#lib/server/waiting.ts';
import type { RequestHandler } from './$types';

/**
 * POST /api/edit/waiting: try the waiting changes again, or forget one.
 * Answers with what's still waiting. JSON only, like /api/edit.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Send JSON.' }, { status: 415 });
	}
	const body = (await request.json().catch(() => null)) as {
		action?: unknown;
		id?: unknown;
	} | null;
	if (body?.action === 'retry' || body?.action === 'retry-now') {
		await sendWaiting(body.action === 'retry-now');
	} else if (body?.action === 'remove' && typeof body.id === 'string') {
		await forgetWaiting(body.id);
	} else {
		return json({ message: 'Unknown action.' }, { status: 400 });
	}
	return json(await waitingSummary());
};
