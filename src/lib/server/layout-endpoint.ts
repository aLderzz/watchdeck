/**
 * The save endpoint shared by Discover's and Home's shelf editors
 * (POST /api/discover/layout, 0.6.0; POST /api/home/layout, 0.10.0).
 *
 * Body: `{ shelves: [...] }` to save a layout, or `{ reset: true }` to go back
 * to the default shelves. Answers with the layout now in force.
 */
import { json, type RequestHandler } from '@sveltejs/kit';
import { parseLayout, type LayoutPage } from '#lib/shelves.ts';
import { getLayout, resetLayout, saveLayout } from './layouts';

export function layoutEndpoint(page: LayoutPage): RequestHandler {
	return async ({ request }) => {
		// JSON only, so a form on another site can't change your layout.
		if (!request.headers.get('content-type')?.startsWith('application/json')) {
			return json({ message: 'Expected JSON.' }, { status: 415 });
		}
		const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
		if (!body) return json({ message: 'Expected JSON.' }, { status: 400 });

		if (body.reset === true) {
			await resetLayout(page);
		} else {
			const layout = parseLayout(body, page);
			if (typeof layout === 'string') return json({ message: layout }, { status: 400 });
			await saveLayout(layout, page);
		}
		return json({ layout: await getLayout(page) });
	};
}
