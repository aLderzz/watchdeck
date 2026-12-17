/**
 * Calendar: new episodes, show premieres and digital film releases for the
 * watchlist and the shows you watch, from your tracking provider (see
 * providers/). One request per date range, cached until your watches or
 * watchlist change or the date moves on (0.9.0).
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import { cachedKept } from './cache';
import { LIBRARY_TTL, prefix } from './library';
import { provider } from './providers';

/**
 * Collapse several episodes of one show on the same day (a binge drop)
 * into one row: "S03E01–E08", 8 episodes.
 */
function groupBinges(events: CalendarEvent[]): CalendarEvent[] {
	const out: CalendarEvent[] = [];
	const groups = new Map<string, CalendarEvent[]>();
	for (const e of events) {
		if (e.type !== 'show' || !e.code) {
			out.push(e);
			continue;
		}
		const key = `${e.date}:${e.tmdbId}`;
		const list = groups.get(key);
		if (list) list.push(e);
		else groups.set(key, [e]);
	}
	for (const list of groups.values()) {
		if (list.length === 1) {
			out.push(list[0]);
			continue;
		}
		const sorted = list.toSorted((a, b) => (a.code ?? '').localeCompare(b.code ?? ''));
		const first = sorted[0];
		const lastCode = sorted.at(-1)!.code ?? '';
		// "S03E01" + "S03E08" → "S03E01–E08" (same season), else "S03E10–S04E02".
		const sameSeason = first.code?.slice(0, 3) === lastCode.slice(0, 3);
		out.push({
			...first,
			id: `${first.id}-group`,
			code: `${first.code}–${sameSeason ? lastCode.slice(3) : lastCode}`,
			episodeTitle: `${list.length} episodes`,
			tag: sorted.find((e) => e.tag)?.tag ?? null,
			count: list.length
		});
	}
	return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/**
 * Calendar events between two days (inclusive, at most 120 days apart).
 * v2: Trakt episodes are dated by their local air day, so drop older copies.
 * v3 (0.9.1): MDBList episodes are too (see localAirDays in providers/mdblist).
 */
export function getCalendar(start: string, end: string) {
	return cachedKept(`${prefix()}calendar:v3:${start}:${end}`, LIBRARY_TTL, async () => {
		const events = await provider().calendar(start, end);
		return groupBinges(events);
	});
}
