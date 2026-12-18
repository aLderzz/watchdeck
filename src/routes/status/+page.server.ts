import { check } from '#lib/server/errors.ts';
import { provider } from '#lib/server/providers/index.ts';
import { getImageConfig, validateToken } from '#lib/server/tmdb.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const tracker = provider();
	const [account, tmdb] = await Promise.all([
		// Your tracking provider's account card (MDBList today).
		check(() => tracker.status()),
		check(async () => {
			await validateToken();
			return getImageConfig();
		})
	]);
	// Requests sent today, by cause (0.9.7). After the account card, so the
	// "used elsewhere" sum uses the counter that card just fetched.
	const usage = tracker.usage ? await check(() => tracker.usage!()) : null;

	return { service: tracker.name, account, tmdb, usage, checkedAt: new Date().toISOString() };
};
