import { dayKey, gridDays, isPremiere } from '#lib/calendar.ts';
import { getCalendar } from '#lib/server/calendar.ts';
import { check } from '#lib/server/errors.ts';
import { getUpNext, getWatchedIds } from '#lib/server/library.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const today = dayKey(new Date());
	const param = url.searchParams.get('month');
	const month = param && /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : today.slice(0, 7);

	// Fetch the whole visible grid (up to 6 weeks) in one request.
	const days = gridDays(month);
	const [events, ids, upNext] = await Promise.all([
		check(() => getCalendar(days[0], days.at(-1)!)),
		getWatchedIds().catch(() => null),
		getUpNext().catch(() => null)
	]);
	if (!events.ok || !ids || !upNext) return { month, today, events };

	// A premiere is "next for you" if you've started the show and have nothing older
	// left to watch: either it's not in Up Next, or your next episode isn't before it.
	const nextAired = new Map(
		upNext.map((u) => [u.tmdbId, u.airDate ? dayKey(new Date(u.airDate)) : null])
	);
	const marked = events.data.map((e) => {
		if (!isPremiere(e) || !ids.shows.has(e.tmdbId)) return e;
		const next = nextAired.get(e.tmdbId);
		return { ...e, caughtUp: next === undefined || next === null || next >= e.date };
	});
	return { month, today, events: { ok: true as const, data: marked } };
};
