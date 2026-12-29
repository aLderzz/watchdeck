import { fail } from '@sveltejs/kit';
import { check } from '#lib/server/errors.ts';
import { getHistory } from '#lib/server/library.ts';
import { writeHideSpoilers, writeTheme } from '#lib/server/session.ts';
import { isTheme } from '#lib/theme.ts';
import type { Actions, PageServerLoad } from './$types';

/** How much of your history More shows before the link to the rest. */
const RECENT = 8;

/**
 * The More tab (black glass look): the settings you change most, links to
 * the pages without a tab, and what you watched lately. History is the same
 * cached copy its own page uses.
 */
export const load: PageServerLoad = async () => {
	const history = await check(getHistory);
	return { recent: history.ok ? { ...history, data: history.data.slice(0, RECENT) } : history };
};

export const actions: Actions = {
	theme: async ({ request, cookies }) => {
		const value = (await request.formData()).get('theme');
		if (!isTheme(value)) return fail(400, { message: 'Pick light, dark or match phone.' });
		writeTheme(cookies, value);
	},

	spoilers: async ({ request, cookies }) => {
		const value = (await request.formData()).get('hide');
		if (value !== 'on' && value !== 'off') return fail(400, { message: 'Pick on or off.' });
		writeHideSpoilers(cookies, value === 'on');
	}
};
