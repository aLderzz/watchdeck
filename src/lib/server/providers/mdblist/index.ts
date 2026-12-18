/**
 * MDBList as a tracking provider (Trakt integration, session 1). The requests
 * and their parameters are the same ones library.ts, calendar.ts and
 * discover.ts used to make directly; only where they live has changed.
 *
 * Quota: MDBList's free tier allows 1,000 requests a day per account, so the
 * callers cache each answer (usually 15 minutes; see library.ts).
 */
import { addDays, type CalendarEvent } from '#lib/calendar.ts';
import type { ComingUp, HistoryEntry, UpNextItem } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import type { TitleRatings } from '#lib/ratings.ts';
import { cachedOnDisk } from '../../disk-cache';
import { ApiError } from '../../errors';
import { region, viewer } from '../../session';
import { getEpisodes } from '../../tmdb';
import { latest, type ChartKind, type TrackingProvider, type WatchedTitle } from '../provider';
import { get, getUser, lastKnownRateLimit, SERVICE } from './client';
import { usageReport } from './usage';
import {
	chartItems,
	dropDuplicatePremieres,
	episodeLabel,
	itemsOf,
	LIST_PARAMS,
	RATINGS_STORE,
	RATINGS_TTL,
	tmdbPath,
	toEvent,
	toLibraryItems,
	toLikedList,
	type IdsOnly,
	type RawChart,
	type RawEvent,
	type RawLikedList,
	type RawPlay,
	type RawUpNext,
	type RawWatchedEpisode,
	type RawWatchedMovie,
	type RawWatchedTitle
} from './convert';
import { editOnMdblist } from './edit';

/** MDBList's official list behind each Discover chart (they come from Trakt). */
const CHART_SLUGS: Record<ChartKind, string> = {
	trending: 'trending',
	'most-watched': 'most-watched-week',
	anticipated: 'anticipated'
};

/**
 * Stop fetching ratings once fewer than this many requests are left today,
 * keeping the rest for watch tracking and lists.
 */
const RATINGS_RESERVE = 200;

/** True if the reserve is reached and the daily counter hasn't reset yet. */
function inReserve(): boolean {
	const lastKnown = lastKnownRateLimit();
	if (!lastKnown || lastKnown.remaining === null) return false;
	const resetPassed = lastKnown.resetsAt !== null && Date.parse(lastKnown.resetsAt) <= Date.now();
	return !resetPassed && lastKnown.remaining < RATINGS_RESERVE;
}

type RawTitle = {
	score: number | null;
	ratings?: { source: string; value: number | null; votes: number | null }[];
};

export const mdblist: TrackingProvider = {
	name: SERVICE,

	// MDBList updates Up Next and history in the background, so a refetch
	// straight after an edit can still be stale.
	settleDelays: [45_000, 120_000],

	/** GET /sync/last_activities (0.9.0): category-level "last changed" times. */
	async lastActivities() {
		type Raw = Partial<
			Record<
				| 'watched_at'
				| 'season_watched_at'
				| 'episode_watched_at'
				| 'watchlisted_at'
				| 'dropped_at'
				| 'list_updated_at'
				| 'liked_lists_updated_at',
				string | null
			>
		>;
		const { data } = await get<Raw>('/sync/last_activities', {
			append_to_response: 'liked_lists'
		});
		return {
			watched: latest(data.watched_at, data.season_watched_at, data.episode_watched_at),
			watchlist: data.watchlisted_at ?? null,
			dropped: data.dropped_at ?? null,
			lists: data.list_updated_at ?? null,
			liked: data.liked_lists_updated_at ?? null
		};
	},

	async watchlist() {
		const { data } = await get<unknown>('/watchlist/items', { ...LIST_PARAMS, sort: 'added' });
		return toLibraryItems(itemsOf(data));
	},

	async upcomingEpisodes() {
		const { data } = await get<{ items: RawUpNext[] }>('/upnext/upcoming/episodes', {
			days: '90',
			limit: '100',
			air_date_format: 'instant'
		});
		const map = new Map<number, ComingUp>();
		for (const item of data.items) {
			const ep = item.next_episode;
			if (ep?.air_date) map.set(item.show.ids.tmdb, { date: ep.air_date, label: episodeLabel(ep) });
		}
		return map;
	},

	async upNext() {
		// 100 per page; page through with offset (capped at 1,000 shows).
		const items: RawUpNext[] = [];
		for (let offset = 0; offset < 1000; offset += 100) {
			const { data } = await get<{ items: RawUpNext[]; has_more?: boolean }>('/upnext', {
				limit: '100',
				offset: String(offset),
				air_date_format: 'instant',
				append_to_response: 'providers',
				region: region()
			});
			items.push(...data.items);
			if (!data.has_more || data.items.length === 0) break;
		}
		return items.flatMap((item): UpNextItem[] => {
			const ep = item.next_episode;
			if (!ep) return [];
			return [
				{
					tmdbId: item.show.ids.tmdb,
					title: item.show.title,
					posterPath: tmdbPath(item.show.poster),
					code: ep.display_code ?? '',
					season: ep.season,
					episode: ep.episode,
					episodeTitle: ep.title,
					airDate: ep.air_date,
					isNew: item.is_newly_aired ?? false,
					lastWatchedAt: item.last_watched_at ?? null,
					watched: item.progress?.watched_episode_count ?? 0,
					total: item.progress?.total_episode_count ?? 0,
					providers: (item.show.providers ?? []).map((p) => ({
						id: p.id,
						name: p.name,
						logoPath: tmdbPath(p.logo)
					}))
				}
			];
		});
	},

	async history() {
		const params = { limit: '100', append_to_response: 'poster' };
		const [movies, episodes] = await Promise.all([
			get<{ movies?: RawWatchedMovie[] }>('/sync/watched', { ...params, mediatype: 'movie' }),
			get<{ episodes?: RawWatchedEpisode[] }>('/sync/watched', { ...params, mediatype: 'episode' })
		]);
		const pad = (n: number) => String(n).padStart(2, '0');
		const entries: HistoryEntry[] = [
			...(movies.data.movies ?? []).map((m) => ({
				type: 'movie' as const,
				tmdbId: m.movie.ids.tmdb,
				title: m.movie.title,
				detail: null,
				posterPath: tmdbPath(m.movie.poster),
				watchedAt: m.last_watched_at
			})),
			...(episodes.data.episodes ?? []).map((e) => ({
				type: 'show' as const,
				tmdbId: e.episode.show.ids.tmdb,
				title: e.episode.show.title,
				detail: `S${pad(e.episode.season)}E${pad(e.episode.number)}${e.episode.name ? ` · ${e.episode.name}` : ''}`,
				// MDBList only sends the episode still; library.ts fills in the show's poster.
				posterPath: null,
				watchedAt: e.last_watched_at
			}))
		];
		return entries;
	},

	async watchedIds() {
		const [movies, shows] = await Promise.all([
			get<IdsOnly>('/sync/watched', { extended: 'ids_only', mediatype: 'movie', limit: '1000' }),
			get<IdsOnly>('/sync/watched', { extended: 'ids_only', mediatype: 'show', limit: '1000' })
		]);
		return {
			movies: new Set((movies.data.movies ?? []).map((m) => m.tmdb)),
			shows: new Set((shows.data.shows ?? []).map((s) => s.tmdb)),
			// MDBList's `completed` stays false until a show ends.
			showsInProgress: new Set(
				(shows.data.shows ?? []).filter((s) => s.completed === false).map((s) => s.tmdb)
			)
		};
	},

	async watchedTitles() {
		const [movies, shows] = await Promise.all([
			get<{ movies?: RawWatchedTitle[] }>('/sync/watched', { mediatype: 'movie', limit: '1000' }),
			get<{ shows?: RawWatchedTitle[] }>('/sync/watched', { mediatype: 'show', limit: '1000' })
		]);
		const out: WatchedTitle[] = [];
		for (const [type, rows] of [
			['movie', movies.data.movies ?? []],
			['show', shows.data.shows ?? []]
		] as const) {
			for (const row of rows) {
				const item = row.movie ?? row.show;
				const tmdbId = item?.ids?.tmdb;
				if (item && tmdbId) {
					out.push({ type, tmdbId, title: item.title, lastWatched: row.last_watched_at });
				}
			}
		}
		return out;
	},

	async moviePlays(tmdbId) {
		const { data } = await get<{ plays: RawPlay[] }>(`/sync/history/movie/tmdb/${tmdbId}`);
		return data.plays.map((p) => ({ playId: p.play_id, watchedAt: p.watched_at }));
	},

	/**
	 * Asks MDBList for each episode's watched state, which updates the moment
	 * you tick (history lags behind). One request per 100 aired episodes.
	 */
	async showProgress(_tmdbId, episodes) {
		const byId = new Map(episodes.map((e) => [e.id, `${e.season}:${e.number}`]));
		const ids = [...byId.keys()];
		const chunks: number[][] = [];
		for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
		const results = await Promise.all(
			chunks.map((chunk) =>
				get<{ items: { id: number; watched: boolean }[] }>(
					'/sync/state/episode/tmdb',
					{},
					{ ids: chunk }
				)
			)
		);
		return results.flatMap(({ data }) =>
			data.items.flatMap((i) => (i.watched && byId.has(i.id) ? [byId.get(i.id)!] : []))
		);
	},

	async droppedIds() {
		const { data } = await get<{ shows?: { show: { ids: { tmdb?: number } } }[] }>(
			'/sync/dropped',
			{ limit: '1000' }
		);
		return new Set((data.shows ?? []).flatMap((s) => s.show.ids.tmdb ?? []));
	},

	async likedLists() {
		const { data } = await get<{ lists: RawLikedList[] }>('/lists/liked', {
			limit: '100',
			append_to_response: 'poster'
		});
		return data.lists.map(toLikedList);
	},

	async ownLists() {
		// Answers with a bare array; accept a { lists } wrapper too, like /lists/liked.
		const { data } = await get<RawLikedList[] | { lists?: RawLikedList[] }>('/lists/user');
		const lists = Array.isArray(data) ? data : (data.lists ?? []);
		return lists.map((l) => toLikedList({ ...l, user_name: l.user_name ?? viewer().name }));
	},

	async listInfo(id) {
		const { data } = await get<RawLikedList | RawLikedList[]>(`/lists/${id}`);
		return toLikedList(Array.isArray(data) ? data[0] : data);
	},

	async listItems(id) {
		const { data } = await get<unknown>(`/lists/${id}/items`, LIST_PARAMS);
		return toLibraryItems(itemsOf(data));
	},

	/**
	 * New episodes, show premieres and digital film releases for the watchlist
	 * and the shows you watch (as set in MDBList's Preferences › Calendar).
	 */
	async calendar(start, end): Promise<CalendarEvent[]> {
		const { data } = await get<{ events: RawEvent[] }>('/calendar/events', {
			start,
			// A day extra: an episode MDBList puts on the day after `end` can
			// move back onto it (see localAirDays), and the filter trims the rest.
			end: addDays(end, 1),
			limit: '1000',
			append_to_response: 'providers',
			region: region()
		});
		const raw = await localAirDays(data.events);
		const events = raw
			.map(toEvent)
			.filter((e): e is CalendarEvent => e !== null && e.date >= start && e.date <= end);
		return dropDuplicatePremieres(events);
	},

	async chart(kind, type, limit) {
		const { data } = await get<unknown>(`/lists/official/${CHART_SLUGS[kind]}/items`, {
			...LIST_PARAMS,
			mediatype: type,
			limit: String(limit)
		});
		return toLibraryItems(itemsOf(data));
	},

	async streamingTop10(service, type: MediaType) {
		const { data } = await get<RawChart>(
			`/justwatch/streaming-charts/${type === 'movie' ? 'movie' : 'show'}`,
			{ country: region(), provider: service, x: '10', rank: '7' }
		);
		return chartItems(data, type);
	},

	/**
	 * Ratings from every source MDBList knows (IMDb, RT, Metacritic,
	 * Letterboxd…). Detail pages only: one request per title, cached on disk
	 * for 7 days (the maximum MDBList allows for personal use).
	 */
	ratings(type, tmdbId): Promise<TitleRatings> {
		return cachedOnDisk(RATINGS_STORE, `${type}:${tmdbId}`, RATINGS_TTL, async () => {
			if (inReserve()) {
				throw new ApiError(
					SERVICE,
					'rate_limited',
					`Ratings paused: fewer than ${RATINGS_RESERVE} MDBList requests left today, kept for lists.`
				);
			}
			const { data } = await get<RawTitle>(`/tmdb/${type}/${tmdbId}`);
			return {
				score: data.score && data.score > 0 ? data.score : null,
				ratings: (data.ratings ?? [])
					.filter((r) => r.value !== null)
					.map((r) => ({ source: r.source, value: r.value as number, votes: r.votes }))
			};
		});
	},

	usage: usageReport,

	budget() {
		const last = lastKnownRateLimit();
		if (!last || last.limit === null || last.remaining === null) return null;
		// After the reset, the old count no longer says anything about today.
		if (last.resetsAt && Date.parse(last.resetsAt) <= Date.now()) return null;
		return { limit: last.limit, remaining: last.remaining, resetsAt: last.resetsAt };
	},

	async status() {
		const { user, rateLimit } = await getUser();
		const lists = user.limits?.lists ?? '—';
		const items = user.limits?.lists_items ?? '—';
		return {
			rows: [
				{ label: 'Account', value: user.username },
				{ label: 'Plan', value: `${user.plan}${user.is_supporter ? ' (supporter)' : ''}` },
				{ label: 'Daily limit', value: rateLimit.limit?.toString() ?? null },
				{ label: 'Remaining today', value: rateLimit.remaining?.toString() ?? null },
				{ label: 'Resets', value: rateLimit.resetsAt, time: true },
				{ label: 'Lists allowed', value: `${lists} (${items} items)` }
			]
		};
	},

	edit: editOnMdblist
};

/**
 * Moves each episode onto the day it airs where the show is made (0.9.1).
 * MDBList dates calendar episodes by their air time in UK time (UTC), so a US show
 * at 9 pm on a Friday (2 am Saturday here) landed on Saturday: the same slip
 * Trakt had (see airDay in trakt/convert.ts). MDBList doesn't say which
 * timezone a show airs in, but TMDB's episode air date is the local day, so
 * that's used instead. The TMDB season lists are cached for 12 hours and are
 * the ones show pages already load, and they cost no MDBList requests.
 *
 * Only a one-day move is taken: a bigger gap means the two sites disagree
 * about the date itself (e.g. a reschedule), and MDBList's date is kept.
 * If TMDB can't answer, MDBList's dates are kept too.
 */
async function localAirDays(events: RawEvent[]): Promise<RawEvent[]> {
	const seasons = new Map<number, Set<number>>();
	for (const e of events) {
		if (e.type !== 'episode' || !e.show_tmdb || e.season_number == null) continue;
		const set = seasons.get(e.show_tmdb) ?? new Set<number>();
		set.add(e.season_number);
		seasons.set(e.show_tmdb, set);
	}
	const airDays = new Map<string, string>();
	await Promise.all(
		[...seasons].map(async ([show, set]) => {
			const bySeason = await getEpisodes(
				show,
				[...set].sort((a, b) => a - b)
			).catch(() => null);
			for (const list of Object.values(bySeason ?? {})) {
				for (const ep of list) {
					if (ep.airDate) airDays.set(`${show}:${ep.season}:${ep.number}`, ep.airDate);
				}
			}
		})
	);
	const dayMs = 86_400_000;
	return events.map((e) => {
		const tmdbDay = airDays.get(`${e.show_tmdb}:${e.season_number}:${e.episode_number}`);
		const mdbDay = e.start.slice(0, 10);
		if (e.type !== 'episode' || !tmdbDay || tmdbDay === mdbDay) return e;
		if (Math.abs(Date.parse(tmdbDay) - Date.parse(mdbDay)) > dayMs) return e;
		return { ...e, start: tmdbDay };
	});
}
