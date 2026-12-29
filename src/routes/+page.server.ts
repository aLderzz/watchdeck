import { addDays, dayKey } from '#lib/calendar.ts';
import { comingUpRows, homeOrder, trendingRows } from '#lib/home.ts';
import { getCalendar } from '#lib/server/calendar.ts';
import { getTrending } from '#lib/server/discover.ts';
import { check } from '#lib/server/errors.ts';
import { getHomeExtras } from '#lib/server/home.ts';
import { getLayout } from '#lib/server/layouts.ts';
import { getUpNext } from '#lib/server/library.ts';
import { readHideSpoilers } from '#lib/server/session.ts';
import { loadShelfViews } from '#lib/server/shelf-views.ts';
import type { HomeSection } from '#lib/shelves.ts';
import type { PageServerLoad } from './$types';

type Result<T> = { ok: true; data: T } | { ok: false; message: string };
/** Dates whose wide artwork Home asks TMDB for; the rest use the poster, cropped. */
const WIDE_COUNT = 12;
const skipped = { ok: false, message: 'Not on Home.' } as const;

export const load: PageServerLoad = async ({ cookies }) => {
	const today = dayKey(new Date());
	// Customisable Home (0.10.0): your layout says which sections show, in
	// what order, and which Discover shelves sit between them.
	const layout = await getLayout('home');
	const section = (key: HomeSection) =>
		layout.shelves.find((s) => s.source.kind === 'home' && s.source.section === key);
	const upNextCard = section('up-next');
	const continueRow = section('continue');
	const films = section('films');

	// Coming up looks four weeks ahead; This week is the start of the same answer,
	// so having both costs no more than one.
	const comingUp = section('coming-up');
	const [upNext, calendar] = await Promise.all([
		upNextCard || continueRow || comingUp ? check(getUpNext) : Promise.resolve(skipped),
		comingUp || section('week')
			? check(() => getCalendar(today, addDays(today, comingUp ? 28 : 6)))
			: Promise.resolve(skipped as Result<Awaited<ReturnType<typeof getCalendar>>>)
	]);
	// The shows Home draws: the Up next card's, then the Continue row's.
	const shown = (upNextCard ? 1 : 0) + (continueRow?.limit ?? 0);
	const shows = upNext.ok ? homeOrder(upNext.data).slice(0, shown) : [];
	const hasShelves = layout.shelves.some((s) => s.source.kind !== 'home');
	const weekEnd = addDays(today, 6);
	const week = calendar.ok
		? { ok: true as const, data: calendar.data.filter((e) => e.date <= weekEnd) }
		: calendar;
	const nextDates = calendar.ok
		? {
				ok: true as const,
				data: comingUpRows(calendar.data, upNext.ok ? upNext.data : [], today)
			}
		: calendar;
	return {
		today,
		layout: layout.shelves,
		upNext,
		week,
		comingUp: nextDates,
		// The trending chart is Discover's (one copy a day), streamed in like the extras.
		trending: section('trending')
			? check(async () => trendingRows(await getTrending()))
			: Promise.resolve(null),
		// Home redesign (0.8.0): artwork, films, tonight's pick and the week's count
		// are extras. Returned as a promise (not awaited), so SvelteKit sends the
		// page straight away and streams these in when they're ready.
		extras: getHomeExtras(shows, today, readHideSpoilers(cookies), {
			upNext: !!upNextCard,
			films: films?.limit ?? 0,
			tonight: !!section('tonight'),
			toWatch: !!section('watchlist'),
			// Any day's list can be opened, so the week's titles too (a few at most).
			comingUp:
				comingUp && nextDates.ok && week.ok
					? [...nextDates.data, ...week.data].slice(0, WIDE_COUNT)
					: []
		}).catch(() => null),
		// Shelves added from Discover (0.10.0) stream in the same way.
		shelves: hasShelves ? loadShelfViews(layout.shelves).catch(() => null) : Promise.resolve(null)
	};
};
