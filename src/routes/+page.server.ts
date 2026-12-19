import { addDays, dayKey } from '#lib/calendar.ts';
import { homeOrder } from '#lib/home.ts';
import { getCalendar } from '#lib/server/calendar.ts';
import { check } from '#lib/server/errors.ts';
import { getHomeExtras } from '#lib/server/home.ts';
import { getLayout } from '#lib/server/layouts.ts';
import { getUpNext } from '#lib/server/library.ts';
import { readHideSpoilers } from '#lib/server/session.ts';
import { loadShelfViews } from '#lib/server/shelf-views.ts';
import type { HomeSection } from '#lib/shelves.ts';
import type { PageServerLoad } from './$types';

type Result<T> = { ok: true; data: T } | { ok: false; message: string };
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

	const [upNext, week] = await Promise.all([
		upNextCard || continueRow ? check(getUpNext) : Promise.resolve(skipped),
		section('week')
			? check(() => getCalendar(today, addDays(today, 6)))
			: Promise.resolve(skipped as Result<Awaited<ReturnType<typeof getCalendar>>>)
	]);
	// The shows Home draws: the Up next card's, then the Continue row's.
	const shown = (upNextCard ? 1 : 0) + (continueRow?.limit ?? 0);
	const shows = upNext.ok ? homeOrder(upNext.data).slice(0, shown) : [];
	const hasShelves = layout.shelves.some((s) => s.source.kind !== 'home');
	return {
		today,
		layout: layout.shelves,
		upNext,
		week,
		// Home redesign (0.8.0): artwork, films, tonight's pick and the week's count
		// are extras. Returned as a promise (not awaited), so SvelteKit sends the
		// page straight away and streams these in when they're ready.
		extras: getHomeExtras(shows, today, readHideSpoilers(cookies), {
			upNext: !!upNextCard,
			films: films?.limit ?? 0,
			tonight: !!section('tonight')
		}).catch(() => null),
		// Shelves added from Discover (0.10.0) stream in the same way.
		shelves: hasShelves ? loadShelfViews(layout.shelves).catch(() => null) : Promise.resolve(null)
	};
};
