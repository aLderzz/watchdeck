import { json } from '@sveltejs/kit';
import type { EditResult } from '#lib/edit.ts';
import { BadEdit, parseEdit, performEdit } from '#lib/server/edit.ts';
import { ApiError } from '#lib/server/errors.ts';
import type { RequestHandler } from './$types';

const fail = (status: number, message: string) => json({ message }, { status });

/**
 * POST /api/edit: one change to your library (see #lib/edit.ts).
 * JSON only, so another website can't submit it from your browser
 * (a cross-site JSON request needs CORS approval, which this never gives).
 */
export const POST: RequestHandler = async ({ request }) => {
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return fail(415, 'Send JSON.');
	}
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return fail(400, 'Invalid JSON.');
	}
	try {
		const result = await performEdit(parseEdit(body));
		return json({ at: Date.now(), ...result } satisfies EditResult);
	} catch (err) {
		if (err instanceof BadEdit) return fail(400, err.message);
		// MDBList's own error, already worded safely (never includes the API key).
		if (err instanceof ApiError) return fail(502, err.message);
		throw err;
	}
};
