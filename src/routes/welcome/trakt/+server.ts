import { json } from '@sveltejs/kit';
import { ApiError } from '#lib/server/errors.ts';
import { checkTraktSignIn } from '#lib/server/providers/trakt/device.ts';
import type { RequestHandler } from './$types';

/**
 * POST /welcome/trakt (Trakt integration): has the code shown on the Welcome
 * page been approved on Trakt yet? The page asks every few seconds. JSON only,
 * like /api/*, so another website's form can't trigger it.
 */
export const POST: RequestHandler = async ({ request, cookies }) => {
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Send JSON.' }, { status: 415 });
	}
	try {
		return json(await checkTraktSignIn(cookies));
	} catch (err) {
		// Trakt busy or unreachable: the page keeps waiting and asks again.
		if (err instanceof ApiError) return json({ state: 'waiting', retryIn: 5000 });
		throw err;
	}
};
