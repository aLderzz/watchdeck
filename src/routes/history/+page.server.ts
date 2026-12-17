import { check } from '#lib/server/errors.ts';
import { getHistory } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	return { history: await check(getHistory) };
};
