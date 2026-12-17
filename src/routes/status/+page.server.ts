import { check } from '#lib/server/errors.ts';
import { provider } from '#lib/server/providers/index.ts';
import { getImageConfig, validateToken } from '#lib/server/tmdb.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [account, tmdb] = await Promise.all([
		// Your tracking provider's account card (MDBList today).
		check(() => provider().status()),
		check(async () => {
			await validateToken();
			return getImageConfig();
		})
	]);

	return { service: provider().name, account, tmdb, checkedAt: new Date().toISOString() };
};
