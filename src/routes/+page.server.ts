import { addDays, dayKey } from '#lib/calendar.ts';
import { CONTINUE_COUNT, homeOrder } from '#lib/home.ts';
import { getCalendar } from '#lib/server/calendar.ts';
import { check } from '#lib/server/errors.ts';
import { getHomeExtras } from '#lib/server/home.ts';
import { getUpNext } from '#lib/server/library.ts';
import { readHideSpoilers } from '#lib/server/session.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const today = dayKey(new Date());
	const [upNext, week] = await Promise.all([
		check(getUpNext),
		check(() => getCalendar(today, addDays(today, 6)))
	]);
	const shows = upNext.ok ? homeOrder(upNext.data).slice(0, CONTINUE_COUNT + 1) : [];
	return {
		today,
		upNext,
		week,
		// Home redesign (0.8.0): artwork, films, tonight's pick and the week's count
		// are extras. Returned as a promise (not awaited), so SvelteKit sends the
		// page straight away and streams these in when they're ready.
		extras: getHomeExtras(shows, today, readHideSpoilers(cookies)).catch(() => null)
	};
};
