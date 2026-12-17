/**
 * Trakt as a tracking provider (Trakt integration).
 *
 * Session 2 built the sign-in; session 3 the library. Each method is one or a
 * few Trakt requests and returns Watchdeck's own shapes; library.ts and
 * friends cache them (usually 15 minutes). Free Trakt apps may make 500 reads
 * per 5 minutes per person, which a cold load of every page stays well under.
 */
import type { CalendarEvent } from '#lib/calendar.ts';
import {
	freshness,
	type ComingUp,
	type HistoryEntry,
	type LikedList,
	type UpNextItem
} from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import { ApiError } from '../../errors';
import { viewer } from '../../session';
import { getPosterPath } from '../../tmdb';
import { latest, type ChartKind, type TrackingProvider, type WatchedTitle } from '../provider';
import type { RawSettings } from './account';
import { activeSignIn, SERVICE } from './auth';
import { get, getAll } from './client';
import {
	comingUp,
	episodeCode,
	movieEvent,
	rowsToItems,
	scoreOf,
	showEvent,
	toItem,
	type TCalendarMovie,
	type TCalendarShow,
	type TEpisode,
	type TList,
	type TListRow,
	type TMovie,
	type TProgress,
	type TShow
} from './convert';
import { editOnTrakt } from './edit';
import { lookup } from './ids';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Run `fn` over `items`, a few at a time (TMDB poster lookups). */
async function eachLimited<T, R>(items: T[], fn: (item: T) => Promise<R>, limit = 8): Promise<R[]> {
	const out: R[] = new Array<R>(items.length);
	let next = 0;
	const worker = async () => {
		while (next < items.length) {
			const i = next++;
			out[i] = await fn(items[i]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return out;
}

/** Posters from TMDB (cached for weeks), since Trakt's artwork isn't ours to keep. */
export async function withPosters<
	T extends { type?: MediaType; tmdbId: number; posterPath: string | null }
>(items: T[], type?: MediaType): Promise<T[]> {
	return eachLimited(items, async (item) => {
		if (item.posterPath) return item;
		const t = item.type ?? type ?? 'show';
		return { ...item, posterPath: await getPosterPath(t, item.tmdbId).catch(() => null) };
	});
}

const plural = (type: MediaType) => (type === 'movie' ? 'movies' : 'shows');

/** "YYYY-MM-DD" plus n days. */
function addDays(day: string, n: number): string {
	const d = new Date(`${day}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

const daysBetween = (a: string, b: string) =>
	Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** Trakt's calendars cover at most 33 days per request, so longer ranges go in pieces. */
async function calendarRows<T>(kind: 'shows' | 'streaming', start: string, end: string) {
	const rows: T[] = [];
	for (let from = start; from <= end; from = addDays(from, 31)) {
		const days = Math.min(31, daysBetween(from, end) + 1);
		const { data } = await get<T[]>(`/calendars/my/${kind}/${from}/${days}`, {
			extended: 'full'
		});
		rows.push(...data);
	}
	return rows;
}

/** Watchlisted titles as "type:tmdbId" keys (cheap: no extended info). */
async function watchlistKeys(): Promise<Set<string>> {
	const keys = new Set<string>();
	for (const type of ['movie', 'show'] as const) {
		const rows = await getAll<TListRow>(`/sync/watchlist/${plural(type)}/added/desc`);
		for (const row of rows) {
			const id = (row.movie ?? row.show)?.ids.tmdb;
			if (id) keys.add(`${type}:${id}`);
		}
	}
	return keys;
}

/** Shows Trakt treats as finished for good. */
const ended = (show: TShow) => show.status === 'ended' || show.status === 'canceled';

const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

const CHART_PATHS: Record<ChartKind, string> = {
	trending: 'trending',
	'most-watched': 'watched/weekly',
	anticipated: 'anticipated'
};

export const trakt: TrackingProvider = {
	name: SERVICE,
	// Trakt applies edits straight away; nothing to wait for.
	settleDelays: [],

	/**
	 * GET /sync/last_activities (0.9.0). Trakt groups the times by type;
	 * we only need when watches, the watchlist, dropped shows and lists changed.
	 */
	async lastActivities() {
		type At = Record<string, string | null | undefined> | undefined;
		const { data } = await get<{
			movies?: At;
			episodes?: At;
			shows?: At;
			seasons?: At;
			watchlist?: At;
			lists?: At;
		}>('/sync/last_activities');
		return {
			watched: latest(data.movies?.watched_at, data.episodes?.watched_at),
			watchlist:
				data.watchlist?.updated_at ??
				latest(
					data.movies?.watchlisted_at,
					data.shows?.watchlisted_at,
					data.seasons?.watchlisted_at,
					data.episodes?.watchlisted_at
				),
			// Trakt's "dropped" shows are hidden from progress.
			dropped: latest(data.shows?.dropped_at, data.shows?.hidden_at),
			lists: data.lists?.updated_at ?? null,
			liked: data.lists?.liked_at ?? null
		};
	},

	// Library -------------------------------------------------------------

	async watchlist() {
		const [movies, shows] = await Promise.all(
			(['movie', 'show'] as const).map((type) =>
				getAll<TListRow>(`/sync/watchlist/${plural(type)}/added/desc`, { extended: 'full' })
			)
		);
		const items = rowsToItems([...movies, ...shows]).sort((a, b) =>
			(b.addedAt ?? '').localeCompare(a.addedAt ?? '')
		);
		return withPosters(items);
	},

	async upcomingEpisodes() {
		const start = today();
		const rows = await calendarRows<TCalendarShow>('shows', start, addDays(start, 89));
		const map = new Map<number, ComingUp>();
		for (const row of rows.sort((a, b) => a.first_aired.localeCompare(b.first_aired))) {
			const id = row.show.ids.tmdb;
			if (id && !map.has(id)) map.set(id, comingUp(row));
		}
		return map;
	},

	async upNext() {
		const rows = await getAll<{ show: TShow; progress: TProgress }>('/sync/progress/up_next', {
			extended: 'full'
		});
		const items = rows.flatMap((row): UpNextItem[] => {
			const ep = row.progress.next_episode;
			const tmdbId = row.show.ids.tmdb;
			if (!ep || !tmdbId) return [];
			const item: UpNextItem = {
				tmdbId,
				title: row.show.title,
				posterPath: null,
				code: episodeCode(ep),
				season: ep.season,
				episode: ep.number,
				episodeTitle: ep.title ?? null,
				airDate: ep.first_aired ?? null,
				isNew: false,
				lastWatchedAt: row.progress.last_watched_at ?? null,
				watched: row.progress.completed,
				total: row.progress.aired,
				// Trakt's "where to watch" is restricted to approved apps, so no logos here.
				providers: []
			};
			item.isNew = freshness(item) !== null;
			return [item];
		});
		return withPosters(items, 'show');
	},

	async history() {
		type Row = {
			id: number;
			watched_at: string;
			type: string;
			movie?: TMovie;
			episode?: TEpisode;
			show?: TShow;
		};
		const [movies, episodes] = await Promise.all([
			get<Row[]>('/sync/history/movies', { limit: '100' }),
			get<Row[]>('/sync/history/episodes', { limit: '100' })
		]);
		const entries: HistoryEntry[] = [];
		for (const row of [...movies.data, ...episodes.data]) {
			if (row.movie?.ids.tmdb) {
				entries.push({
					type: 'movie',
					tmdbId: row.movie.ids.tmdb,
					title: row.movie.title,
					detail: null,
					posterPath: null,
					watchedAt: row.watched_at
				});
			} else if (row.episode && row.show?.ids.tmdb) {
				const name = row.episode.title ? ` · ${row.episode.title}` : '';
				entries.push({
					type: 'show',
					tmdbId: row.show.ids.tmdb,
					title: row.show.title,
					detail: `${episodeCode(row.episode)}${name}`,
					posterPath: null,
					watchedAt: row.watched_at
				});
			}
		}
		// Shows get their posters in library.ts; films need theirs here.
		const films = await withPosters(entries.filter((e) => e.type === 'movie'));
		return [...films, ...entries.filter((e) => e.type === 'show')];
	},

	async watchedIds() {
		type Row = { show: TShow; progress?: TProgress } & TProgress;
		const [movies, shows, progress] = await Promise.all([
			get<{ movie: TMovie }[]>('/sync/watched/movies'),
			get<{ show: TShow }[]>('/sync/watched/shows', { extended: 'noseasons' }),
			getAll<Row>('/sync/progress/watched', { extended: 'full' })
		]);
		const ids = (rows: { ids: { tmdb?: number | null } }[]) =>
			new Set(rows.flatMap((r) => (r.ids.tmdb ? [r.ids.tmdb] : [])));
		return {
			movies: ids(movies.data.map((r) => r.movie)),
			shows: ids(shows.data.map((r) => r.show)),
			// Started and not finished for good: episodes left, or more still to come.
			showsInProgress: ids(
				progress
					.filter((r) => {
						const p = r.progress ?? r;
						return !(ended(r.show) && p.completed >= p.aired);
					})
					.map((r) => r.show)
			)
		};
	},

	async watchedTitles() {
		type Row = { last_watched_at: string; movie?: TMovie; show?: TShow };
		const [movies, shows] = await Promise.all([
			get<Row[]>('/sync/watched/movies'),
			get<Row[]>('/sync/watched/shows', { extended: 'noseasons' })
		]);
		const out: WatchedTitle[] = [];
		for (const [type, rows] of [
			['movie', movies.data],
			['show', shows.data]
		] as const) {
			for (const row of rows) {
				const media = row.movie ?? row.show;
				const tmdbId = media?.ids.tmdb;
				if (media && tmdbId) {
					out.push({ type, tmdbId, title: media.title, lastWatched: row.last_watched_at });
				}
			}
		}
		return out;
	},

	async moviePlays(tmdbId) {
		const { trakt } = await lookup('movie', tmdbId);
		const { data } = await get<{ id: number; watched_at: string }[]>(
			`/sync/history/movies/${trakt}`,
			{ limit: '100' }
		);
		return data.map((p) => ({ playId: p.id, watchedAt: p.watched_at }));
	},

	async showProgress(tmdbId) {
		const { trakt } = await lookup('show', tmdbId);
		const { data } = await get<{
			seasons?: { number: number; episodes: { number: number; completed: boolean }[] }[];
		}>(`/shows/${trakt}/progress/watched`, { hidden: 'false', specials: 'false' });
		return (data.seasons ?? []).flatMap((s) =>
			s.episodes.filter((e) => e.completed).map((e) => `${s.number}:${e.number}`)
		);
	},

	async droppedIds() {
		const rows = await getAll<{ show?: TShow }>('/users/hidden/dropped', { type: 'show' });
		return new Set(rows.flatMap((r) => (r.show?.ids.tmdb ? [r.show.ids.tmdb] : [])));
	},

	// Lists -----------------------------------------------------------------

	async likedLists() {
		const rows = await getAll<{ list?: TList }>('/users/me/likes/lists', {}, 1);
		return rows.flatMap((r): LikedList[] => (r.list ? [toLikedList(r.list)] : []));
	},

	async ownLists() {
		const { data } = await get<TList[]>('/users/me/lists');
		return data.map((l) => toLikedList(l));
	},

	async listInfo(id) {
		const { data } = await get<TList>(`/lists/${id}`);
		return toLikedList(data);
	},

	async listItems(id) {
		const rows = await getAll<TListRow>(`/lists/${id}/items/movie,show`, { extended: 'full' });
		return withPosters(rowsToItems(rows));
	},

	// Calendar and Discover -------------------------------------------------

	/** Episodes of shows you follow, and streaming releases of films on your watchlist. */
	async calendar(start, end) {
		const [shows, movies, watchlist] = await Promise.all([
			// A day either side: an episode's local air day can differ from its
			// UTC day (see airDay), and the filter below trims the extras.
			calendarRows<TCalendarShow>('shows', addDays(start, -1), addDays(end, 1)),
			calendarRows<TCalendarMovie>('streaming', start, end),
			watchlistKeys().catch(() => new Set<string>())
		]);
		const events = [
			...shows.map((r) => showEvent(r, watchlist)),
			...movies.map((r) => movieEvent(r, watchlist))
		].filter((e): e is CalendarEvent => e !== null && e.date >= start && e.date <= end);
		return withPosters(events);
	},

	async chart(kind, type, limit) {
		const rows = await get<TListRow[]>(`/${plural(type)}/${CHART_PATHS[kind]}`, {
			limit: String(limit),
			extended: 'full'
		});
		const items = rows.data.flatMap((r) => {
			const item = toItem(type, type === 'movie' ? r.movie : r.show);
			return item ? [item] : [];
		});
		return withPosters(items);
	},

	// The Top 10s come from JustWatch via MDBList; Trakt has nothing like them.
	streamingTop10: () => Promise.resolve(null),

	// Titles and account ----------------------------------------------------

	/** Trakt's own rating (you said ratings come from Trakt). Cached a week with the id lookup. */
	async ratings(type, tmdbId) {
		const { rating, votes } = await lookup(type, tmdbId);
		const score = scoreOf(rating);
		return {
			score,
			// "trakt" shows as a percentage, like MDBList's Trakt figure did.
			ratings: score === null ? [] : [{ source: 'trakt', value: score, votes }]
		};
	},

	async status() {
		const { cred } = viewer();
		if (cred.kind !== 'trakt')
			throw new ApiError(SERVICE, 'unauthorized', 'Not signed in to Trakt.');
		const [{ data }, signIn] = await Promise.all([
			get<RawSettings>('/users/settings'),
			activeSignIn(cred.sid)
		]);
		return {
			rows: [
				{ label: 'Account', value: data.user.username },
				{ label: 'VIP', value: data.user.vip ? 'Yes' : 'No' },
				{ label: 'App', value: signIn.ownApp ? 'Your own Trakt app' : 'Watchdeck (built in)' },
				{ label: 'Sign-in renews', value: new Date(signIn.expiresAt).toISOString(), time: true }
			]
		};
	},

	edit: editOnTrakt
};

function toLikedList(list: TList): LikedList {
	return {
		id: list.ids.trakt,
		name: list.name,
		owner: list.user?.username ?? '',
		itemCount: list.item_count ?? 0,
		mediatype: null,
		// Trakt doesn't send list artwork; the Lists page shows its placeholder.
		posters: []
	};
}
