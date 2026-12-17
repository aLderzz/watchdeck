/**
 * MDBList calendar: new episodes, show premieres and digital film releases
 * for the watchlist and the shows you watch (as set in MDBList's
 * Preferences > Calendar). One request per date range, cached 15 minutes.
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import { cachedKept } from './cache';
import { LIBRARY_TTL, prefix } from './library';
import { get } from './mdblist';
import { region } from './session';

type RawEvent = {
	id: string;
	type: 'movie' | 'show' | 'episode';
	release_type: 'release' | 'digital' | 'physical' | 'episode' | 'watched';
	start: string;
	title: string;
	episode_title?: string | null;
	show_tmdb?: number;
	tmdb?: number;
	season_number?: number | null;
	episode_number?: number | null;
	display_code?: string | null;
	is_season_premiere?: boolean;
	is_season_finale?: boolean;
	is_mid_season_finale?: boolean;
	release_detail?: string | null;
	poster?: string | null;
	is_watchlist?: boolean;
	providers?: { id: number; name: string; logo: string | null }[];
};

/** MDBList sends full TMDB URLs for posters; keep the path so we can choose a size. */
function tmdbPath(urlOrPath: string | null | undefined): string | null {
	if (!urlOrPath) return null;
	if (urlOrPath.startsWith('/')) return urlOrPath;
	return /\/t\/p\/[^/]+(\/.+)$/.exec(urlOrPath)?.[1] ?? null;
}

function episodeTag(e: RawEvent): string | null {
	if (e.season_number === 1 && e.episode_number === 1) return 'Series premiere';
	if (e.is_season_premiere) return 'Season premiere';
	if (e.is_season_finale) return 'Season finale';
	if (e.is_mid_season_finale) return 'Mid-season finale';
	return null;
}

function toEvent(e: RawEvent): CalendarEvent | null {
	const base = {
		id: e.id,
		date: e.start.slice(0, 10),
		title: e.title,
		posterPath: tmdbPath(e.poster),
		providers: (e.providers ?? []).map((p) => ({
			id: p.id,
			name: p.name,
			logoPath: tmdbPath(p.logo)
		})),
		onWatchlist: e.is_watchlist ?? false,
		count: 1
	};
	const tmdbId = e.show_tmdb ?? e.tmdb;
	if (!tmdbId) return null;

	if (e.type === 'episode') {
		return {
			...base,
			type: 'show',
			tmdbId,
			code: e.display_code ?? null,
			episodeTitle: e.episode_title ?? null,
			tag: episodeTag(e),
			detail: null
		};
	}
	if (e.type === 'show' && e.release_type === 'release') {
		return {
			...base,
			type: 'show',
			tmdbId,
			code: null,
			episodeTitle: null,
			tag: 'Series premiere',
			detail: null
		};
	}
	// Films: digital releases only (when you can watch at home).
	if (e.type === 'movie' && e.release_type === 'digital') {
		return {
			...base,
			type: 'movie',
			tmdbId,
			code: null,
			episodeTitle: null,
			tag: 'Digital release',
			detail: e.release_detail ?? null
		};
	}
	return null;
}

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
 * MDBList sends a show's premiere both as a "release" event and as its first
 * episodes, sometimes a day apart (timezones). Keep the episodes, which say more.
 */
function dropDuplicatePremieres(events: CalendarEvent[]): CalendarEvent[] {
	const dayMs = 86_400_000;
	const episodeDays = new Map<number, number[]>();
	for (const e of events) {
		if (e.type === 'show' && e.code) {
			episodeDays.set(e.tmdbId, [...(episodeDays.get(e.tmdbId) ?? []), Date.parse(e.date)]);
		}
	}
	return events.filter((e) => {
		if (e.type !== 'show' || e.code) return true;
		const days = episodeDays.get(e.tmdbId) ?? [];
		return !days.some((d) => Math.abs(d - Date.parse(e.date)) <= dayMs);
	});
}

/** Calendar events between two days (inclusive, at most 120 days apart). */
export function getCalendar(start: string, end: string) {
	return cachedKept(`${prefix()}calendar:${start}:${end}`, LIBRARY_TTL, async () => {
		const { data } = await get<{ events: RawEvent[] }>('/calendar/events', {
			start,
			end,
			limit: '1000',
			append_to_response: 'providers',
			region: region()
		});
		const events = data.events.map(toEvent).filter((e): e is CalendarEvent => e !== null);
		return groupBinges(dropDuplicatePremieres(events));
	});
}
