/**
 * POST /api/discover/layout: save your Discover shelves (customisable Discover, 0.6.0).
 *
 * Body: `{ shelves: [...] }` to save a layout, or `{ reset: true }` to go back
 * to the default shelves. Answers with the layout now in force.
 */
import { json } from '@sveltejs/kit';
import { getLayout, resetLayout, saveLayout } from '#lib/server/layouts.ts';
import { parseLayout } from '#lib/shelves.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	// JSON only, so a form on another site can't change your layout.
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Expected JSON.' }, { status: 415 });
	}
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) return json({ message: 'Expected JSON.' }, { status: 400 });

	if (body.reset === true) {
		await resetLayout();
	} else {
		const layout = parseLayout(body);
		if (typeof layout === 'string') return json({ message: layout }, { status: 400 });
		await saveLayout(layout);
	}
	return json({ layout: await getLayout() });
};
