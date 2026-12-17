import { check } from '#lib/server/errors.ts';
import { getUser } from '#lib/server/mdblist.ts';
import { getImageConfig, validateToken } from '#lib/server/tmdb.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [mdblist, tmdb] = await Promise.all([
		check(getUser),
		check(async () => {
			await validateToken();
			return getImageConfig();
		})
	]);

	return { mdblist, tmdb, checkedAt: new Date().toISOString() };
};
