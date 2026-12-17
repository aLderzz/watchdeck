import { check } from '#lib/server/errors.ts';
import { getUpNext } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	return { upNext: await check(getUpNext) };
};
