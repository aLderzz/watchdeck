/**
 * Calendar types and helpers (browser-safe).
 *
 * Dates are plain "YYYY-MM-DD" days in the user's MDBList timezone. We never
 * turn them into UTC instants, so an event can't drift onto the wrong day.
 */
import { plainCode } from '#lib/format.ts';
import type { Provider } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';

export type CalendarEvent = {
	id: string;
	/** YYYY-MM-DD */
	date: string;
	type: MediaType;
	tmdbId: number;
	title: string;
	/** Episodes: "S02E08", or "S03E01–E08" once grouped. */
	code: string | null;
	episodeTitle: string | null;
	/** Highlight tag: "Series premiere", "Season finale", "Digital release"… */
	tag: string | null;
	/** Films: where the digital release is, e.g. "Netflix". */
	detail: string | null;
	posterPath: string | null;
	providers: Provider[];
	onWatchlist: boolean;
	/** How many episodes this row stands for (binge drops are grouped). */
	count: number;
	/** Premieres only: you've watched everything before it, so it's next for you (Phase 12). */
	caughtUp?: boolean;
};

/** Season and series premieres (not finales or ordinary episodes). */
export const isPremiere = (e: CalendarEvent) =>
	e.type === 'show' && !!e.tag?.toLowerCase().includes('premiere');

/** "Today", "Tue 29" in the next week, "14 Jan" otherwise. */
export function shortDay(day: string, today: string): string {
	if (day === today) return 'Today';
	const near = day > today && day <= addDays(today, 6);
	return parseDay(day).toLocaleDateString(
		'en-GB',
		near ? { weekday: 'short', day: 'numeric' } : { day: 'numeric', month: 'short' }
	);
}

/**
 * The one thing worth knowing about a date: a finale, a return, or just which
 * episode. `full` (the Calendar) adds the rest of what we know.
 */
export function eventNote(e: CalendarEvent, full = false): string {
	const code = e.code ? plainCode(e.code) : null;
	let note: string;
	if (e.type === 'movie') note = 'Film, out to watch at home';
	else {
		const season = Number(/^S(\d+)/.exec(e.code ?? '')?.[1] ?? 0);
		if (e.tag === 'Season premiere' && season > 1) note = `Back for season ${season}`;
		else if (e.tag === 'Series premiere') note = 'New show';
		else note = e.tag ?? code ?? 'New episode';
	}
	if (!full) return note;
	const where = e.detail ?? e.providers[0]?.name;
	return [
		note,
		code === note ? null : code,
		e.episodeTitle,
		where ? `on ${where}` : null,
		e.caughtUp ? "you're caught up" : null
	]
		.filter(Boolean)
		.join(', ');
}

export type CalendarFilter = 'all' | 'episodes' | 'films';

/** "YYYY-MM-DD" for a local date. */
export function dayKey(d: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local Date for a "YYYY-MM-DD" day (not UTC midnight). */
export function parseDay(day: string): Date {
	const [y, m, d] = day.split('-').map(Number);
	return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
	const d = parseDay(day);
	d.setDate(d.getDate() + n);
	return dayKey(d);
}

/** "YYYY-MM" → first and last day of that month. */
export function monthBounds(month: string): { first: string; last: string } {
	const [y, m] = month.split('-').map(Number);
	return { first: dayKey(new Date(y, m - 1, 1)), last: dayKey(new Date(y, m, 0)) };
}

export function shiftMonth(month: string, n: number): string {
	const [y, m] = month.split('-').map(Number);
	return dayKey(new Date(y, m - 1 + n, 1)).slice(0, 7);
}

export function monthLabel(month: string): string {
	return parseDay(`${month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

/**
 * The days shown in a Monday-first month grid: from the Monday on or before
 * the 1st to the Sunday on or after the last day (4–6 weeks).
 */
export function gridDays(month: string): string[] {
	const { first, last } = monthBounds(month);
	const mondayOffset = (parseDay(first).getDay() + 6) % 7;
	const sundayOffset = (7 - parseDay(last).getDay()) % 7;
	const days: string[] = [];
	for (let d = addDays(first, -mondayOffset); d <= addDays(last, sundayOffset); d = addDays(d, 1)) {
		days.push(d);
	}
	return days;
}

export function matchesFilter(
	e: CalendarEvent,
	filter: CalendarFilter,
	watchlistOnly: boolean,
	premieresOnly = false
) {
	if (watchlistOnly && !e.onWatchlist) return false;
	if (premieresOnly && !isPremiere(e)) return false;
	if (filter === 'episodes') return e.type === 'show';
	if (filter === 'films') return e.type === 'movie';
	return true;
}

/** Group events by day, in date order. */
export function byDay(events: CalendarEvent[]): Map<string, CalendarEvent[]> {
	const map = new Map<string, CalendarEvent[]>();
	for (const e of [...events].sort((a, b) => a.date.localeCompare(b.date))) {
		const list = map.get(e.date);
		if (list) list.push(e);
		else map.set(e.date, [e]);
	}
	return map;
}
