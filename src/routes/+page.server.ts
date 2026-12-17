import { addDays, dayKey } from '#lib/calendar.ts';
import { getCalendar } from '#lib/server/calendar.ts';
import { check } from '#lib/server/errors.ts';
import { getUpNext, getWatchlistWithUpcoming } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const today = dayKey(new Date());
	const [upNext, week, watchlist] = await Promise.all([
		check(getUpNext),
		check(() => getCalendar(today, addDays(today, 6))),
		check(getWatchlistWithUpcoming)
	]);
	const items = watchlist.ok ? watchlist.data : [];
	return {
		today,
		upNext,
		week,
		watchlistError: watchlist.ok ? null : watchlist.message,
		recent: items
			.toSorted((a, b) => Date.parse(b.addedAt ?? '0') - Date.parse(a.addedAt ?? '0'))
			.slice(0, 12)
	};
};
