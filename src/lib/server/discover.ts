/**
 * Discover ("the store"): top picks learned from your watch history, UK
 * streaming Top 10s, trending, most watched and the most anticipated titles
 * that suit you.
 *
 * Quota: the tracking provider (MDBList today) covers the charts, liked lists and your watched titles
 * (about 30 requests for a full refresh). Since 0.9.7 the charts are fetched
 * once a day and shared by every account, and all of it is kept on disk, so a
 * restart costs nothing. Taste data comes from TMDB (no daily cap), cached on
 * disk so each title is fetched once a fortnight.
 */
import type { LibraryItem, LikedList } from '#lib/library.ts';
import type { MediaType } from '#lib/media.ts';
import { SERVICES, type FilterSource, type ShelfMedia } from '#lib/shelves.ts';
import { cached, cachedKept, DAY } from './cache';
import { getLikedLists, getListItems, getWatchedTitles, LIST_TTL, prefix } from './library';
import { provider, type ChartKind } from './providers';
import { region } from './session';
import {
	getCollection,
	getFacts,
	getFiltered,
	getPersonWork,
	getPopularOn,
	getTitle,
	getUpcoming,
	type Candidate,
	type TitleFacts
} from './tmdb';

/**
 * Charts change once a day, so fetch them once a day (12 hours before 0.9.7).
 * They're the same for everyone, so every account on this server shares one
 * copy (per service and region), kept on disk so a restart doesn't refetch them.
 */
const CHART_TTL = DAY;
const sharedKey = (name: string) => `shared:${provider().name}:${region()}:discover:${name}`;

const key = (i: { type: MediaType; tmdbId: number }) => `${i.type}-${i.tmdbId}`;

// ---------------------------------------------------------------------------
// Your taste, from what you've watched
// ---------------------------------------------------------------------------

/** How much recent history to learn from (one TMDB call per title, cached 14 days). */
const SAMPLE_MOVIES = 150;
const SAMPLE_SHOWS = 100;
/** Titles whose recommendations feed "Top picks". */
const SEEDS = 40;

export type Person = {
	id: number;
	name: string;
	role: 'Director' | 'Creator' | 'Actor';
	/** How many of your watched titles they're in. */
	titles: number;
	score: number;
};

export type Taste = {
	/** Facts for your recent titles, most recent first, with a recency weight 1 → ~0.2. */
	recent: (TitleFacts & { weight: number })[];
	/** Genre affinity, 0–1 (1 = your most-watched genre). */
	genres: Map<string, number>;
	people: Person[];
};

/** "Sci-Fi & Fantasy" → ["science fiction", "fantasy"], so film and TV genres line up. */
function genreTokens(names: string[]): string[] {
	return names.flatMap((n) =>
		n
			.toLowerCase()
			.split('&')
			.map((t) => t.trim())
			.map((t) => (t === 'sci-fi' ? 'science fiction' : t))
			.filter(Boolean)
	);
}

export function genreAffinity(taste: Taste, genres: string[] = []): number {
	const tokens = genreTokens(genres);
	if (!tokens.length) return 0;
	return tokens.reduce((sum, t) => sum + (taste.genres.get(t) ?? 0), 0) / tokens.length;
}

/**
 * Learn your taste from your recent watch history: genres, the people who
 * keep turning up, and each title's TMDB recommendations. Costs two provider
 * requests (the watched lists); the rest is TMDB, cached on disk.
 */
export function getTaste(): Promise<Taste> {
	return cached(`${prefix()}discover:taste`, LIST_TTL, async () => {
		const watched = await getWatchedTitles();
		const counts = { movie: 0, show: 0 };
		const sample = watched.filter(
			(w) => ++counts[w.type] <= (w.type === 'movie' ? SAMPLE_MOVIES : SAMPLE_SHOWS)
		);
		const settled = await Promise.allSettled(sample.map((w) => getFacts(w.type, w.tmdbId)));
		const recent = settled.flatMap((r, i) =>
			r.status === 'fulfilled' ? [{ ...r.value, weight: 1 / (1 + i / 30) }] : []
		);

		const genres = new Map<string, number>();
		const people = new Map<number, Person>();
		for (const facts of recent) {
			for (const g of new Set(genreTokens(facts.genres))) {
				genres.set(g, (genres.get(g) ?? 0) + facts.weight);
			}
			const seenHere = new Set<number>();
			for (const p of facts.people) {
				if (seenHere.has(p.id)) continue;
				seenHere.add(p.id);
				const lead = p.role !== 'cast';
				const person = people.get(p.id) ?? {
					id: p.id,
					name: p.name,
					role: p.role === 'director' ? 'Director' : p.role === 'creator' ? 'Creator' : 'Actor',
					titles: 0,
					score: 0
				};
				// Directors and creators shape a title more than any one actor.
				if (lead && person.role === 'Actor')
					person.role = p.role === 'director' ? 'Director' : 'Creator';
				person.titles++;
				person.score += (lead ? 2 : 1) * (0.5 + facts.weight);
				people.set(p.id, person);
			}
		}
		const top = Math.max(1, ...genres.values());
		for (const [g, v] of genres) genres.set(g, v / top);

		return {
			recent,
			genres,
			people: [...people.values()]
				.filter((p) => p.titles >= (p.role === 'Actor' ? 3 : 2))
				.sort((a, b) => b.score - a.score)
				.slice(0, 8)
		};
	});
}

function toItem(c: Candidate, note?: string): LibraryItem {
	return {
		type: c.type,
		tmdbId: c.id,
		title: c.title,
		year: c.year,
		posterPath: c.posterPath,
		backdropPath: c.backdropPath,
		score: null,
		releaseDate: c.date,
		addedAt: null,
		comingUp: null,
		genres: c.genres,
		note
	};
}

const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// Top picks
// ---------------------------------------------------------------------------

export type ListShelf = { list: LikedList; items: LibraryItem[] };

/** Each liked list with its items (cached until the list changes, 0.9.0). */
export async function getListShelves(): Promise<ListShelf[]> {
	const lists = await getLikedLists();
	return Promise.all(lists.map(async (list) => ({ list, items: await getListItems(list.id) })));
}

/**
 * One ranked mix of everything we know: TMDB recommendations from your
 * recent watches (a title suggested by several of them ranks highest),
 * how many of your liked lists it's in, genre match and quality.
 * Excludes anything in `exclude` (watched or on the watchlist).
 */
export function topPicks(taste: Taste, shelves: ListShelf[], exclude: Set<string>): LibraryItem[] {
	type Pick = {
		item: LibraryItem;
		rec: number;
		because: { title: string; weight: number }[];
		lists: number;
		quality: number;
	};
	const picks = new Map<string, Pick>();
	const pick = (item: LibraryItem, quality: number) => {
		const k = key(item);
		let p = picks.get(k);
		if (!p) picks.set(k, (p = { item, rec: 0, because: [], lists: 0, quality }));
		return p;
	};

	for (const seed of taste.recent.slice(0, SEEDS)) {
		seed.recommendations.forEach((c, position) => {
			if (exclude.has(`${c.type}-${c.id}`)) return;
			const p = pick(toItem(c), c.votes >= 50 ? c.vote * 10 : 60);
			const weight = seed.weight * (1 - position / 40);
			p.rec += weight;
			p.because.push({ title: seed.title, weight });
		});
	}
	for (const { items } of shelves) {
		for (const item of items) {
			if (exclude.has(key(item))) continue;
			const p = pick(item, item.score ?? 60);
			p.lists++;
			// Lists carry MDBList scores and genres; prefer them.
			if (item.score) p.item = { ...p.item, score: item.score, genres: item.genres };
		}
	}

	return [...picks.values()]
		.filter((p) => p.rec > 0 || p.lists >= 2)
		.map((p) => {
			const points =
				Math.min(p.rec, 3) * 25 +
				Math.min(p.lists, 4) * 15 +
				genreAffinity(taste, p.item.genres) * 25 +
				p.quality * 0.3;
			const reasons = p.because.sort((a, b) => b.weight - a.weight).map((b) => b.title);
			const note = reasons.length
				? `Because you watched ${reasons.slice(0, 2).join(' & ')}`
				: `In ${p.lists} of your lists`;
			return { item: { ...p.item, note }, points };
		})
		.sort((a, b) => b.points - a.points)
		.slice(0, 30)
		.map((p) => p.item);
}

// ---------------------------------------------------------------------------
// Trending and most watched (from the tracking provider)
// ---------------------------------------------------------------------------

export type Chart = { movies: LibraryItem[]; shows: LibraryItem[] };

/** Cache keys keep the MDBList list names they had before providers existed. */
const CHART_KEYS: Record<ChartKind, string> = {
	trending: 'trending',
	'most-watched': 'most-watched-week',
	anticipated: 'anticipated'
};

function chartList(kind: ChartKind, type: MediaType, limit = 30) {
	return cachedKept(sharedKey(`${CHART_KEYS[kind]}:${type}:${limit}`), CHART_TTL, () =>
		provider().chart(kind, type, limit)
	);
}

async function chartPair(kind: ChartKind): Promise<Chart> {
	const [movies, shows] = await Promise.all([chartList(kind, 'movie'), chartList(kind, 'show')]);
	return { movies, shows };
}

/** What everyone's watching right now. Two requests, cached 12 hours. */
export const getTrending = () => chartPair('trending');
/** The most-watched titles this week. Two requests, cached 12 hours. */
export const getMostWatched = () => chartPair('most-watched');

// ---------------------------------------------------------------------------
// Most anticipated, for you
// ---------------------------------------------------------------------------

/** "crime", "thriller" → "Crime & Thriller". */
const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Unreleased films and new shows (never new seasons), ranked by what
 * predicts you'll like them, since nothing unreleased has real reviews:
 * hype (the provider's anticipated list, TMDB popularity), your genres, whether
 * your recent watches recommend it, and the track record of its director or
 * creator and of earlier films in its series.
 *
 * Costs two provider requests; the rest is TMDB, cached on disk.
 */
export async function anticipatedForYou(taste: Taste, watched: Set<string>) {
	const now = today();
	const upcoming = (date: string | null) => !date || date > now;

	type Pick = { item: LibraryItem; hype: number; because?: string };
	const picks = new Map<string, Pick>();
	const add = (item: LibraryItem, hype: number) => {
		const k = key(item);
		if (watched.has(k) || !upcoming(item.releaseDate)) return;
		const p = picks.get(k);
		if (p) p.hype = Math.max(p.hype, hype);
		else picks.set(k, { item, hype });
	};

	const [mdbMovies, mdbShows, tmdbMovies, tmdbShows] = await Promise.all([
		chartList('anticipated', 'movie', 50).catch(() => []),
		chartList('anticipated', 'show', 50).catch(() => []),
		getUpcoming('movie').catch(() => []),
		getUpcoming('show').catch(() => [])
	]);
	// The provider's list is ranked by anticipation; TMDB's by popularity (a weaker signal).
	for (const list of [mdbMovies, mdbShows]) {
		list.forEach((item, i) => add(item, 1 - i / list.length));
	}
	for (const list of [tmdbMovies, tmdbShows]) {
		list.forEach((c, i) => add(toItem(c), 0.6 * (1 - i / list.length)));
	}
	// Anything your recent watches recommend that isn't out yet.
	for (const seed of taste.recent.slice(0, SEEDS)) {
		for (const c of seed.recommendations) {
			if (!c.date || c.date <= now) continue;
			add(toItem(c), 0.2);
			const p = picks.get(`${c.type}-${c.id}`);
			if (p && !p.because) p.because = seed.title;
		}
	}

	// Look closer at the most promising 60: genres, people, series.
	const shortlist = [...picks.values()]
		.sort((a, b) => b.hype + (b.because ? 0.5 : 0) - (a.hype + (a.because ? 0.5 : 0)))
		.slice(0, 60);
	const favourites = new Map(taste.people.map((p) => [p.id, p]));

	const scored = await Promise.all(
		shortlist.map(async (p) => {
			const facts = await getFacts(p.item.type, p.item.tmdbId).catch(() => null);
			const genres = facts?.genres.length ? facts.genres : (p.item.genres ?? []);
			const leads = (facts?.people ?? []).filter((x) => x.role !== 'cast');

			// Best track record among its directors/creators.
			let track: { name: string; avg: number } | null = null;
			for (const lead of leads.slice(0, 2)) {
				const work = await getPersonWork(lead.id).catch(() => null);
				if (work?.trackRecord && (!track || work.trackRecord > track.avg)) {
					track = { name: lead.name, avg: work.trackRecord };
				}
			}
			// Earlier films in the same series.
			let series: { name: string; avg: number } | null = null;
			if (facts?.collection) {
				const c = await getCollection(facts.collection.id).catch(() => null);
				const rated = (c?.parts ?? []).filter((x) => x.date && x.date <= now && x.votes >= 200);
				if (rated.length) {
					series = {
						name: facts.collection.name.replace(/ Collection$/, ''),
						avg: rated.reduce((s, x) => s + x.vote, 0) / rated.length
					};
				}
			}
			const favourite = leads.map((x) => favourites.get(x.id)).find(Boolean) ?? null;
			const affinity = genreAffinity(taste, genres);
			const pedigree = Math.max(track?.avg ?? 0, series?.avg ?? 0);

			const points =
				p.hype * 30 +
				affinity * 30 +
				(p.because ? 25 : 0) +
				(favourite ? 20 : 0) +
				Math.min(Math.max((pedigree - 6.5) * 15, 0), 30);

			// Say why, most persuasive reason first.
			const fmt = (n: number) => n.toFixed(1);
			const matching = [...new Set(genres)]
				.filter((g) => genreAffinity(taste, [g]) >= 0.5)
				.slice(0, 2)
				.map(titleCase);
			const note = favourite
				? `From ${favourite.name}, ${favourite.titles} you've watched`
				: track && track.avg >= 7.2
					? `${track.name}'s work averages ${fmt(track.avg)}`
					: series && series.avg >= 7
						? `${series.name} films average ${fmt(series.avg)}`
						: p.because
							? `Because you watched ${p.because}`
							: matching.length
								? `Matches your ${matching.join(' & ')}`
								: p.hype >= 0.7
									? 'Highly anticipated'
									: undefined;

			const date = p.item.releaseDate;
			const item: LibraryItem = {
				...p.item,
				genres,
				note: date ? note : [note, 'Date TBA'].filter(Boolean).join(' · '),
				comingUp: date
					? { date, label: p.item.type === 'movie' ? 'Film release' : 'Series premiere' }
					: null
			};
			return { item, points };
		})
	);

	return scored
		.sort((a, b) => b.points - a.points)
		.slice(0, 30)
		.map((s) => s.item);
}

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------

export type ServiceChart = {
	code: string;
	name: string;
	/** "top10": the weekly Top 10 (MDBList). "popular": most popular right now (TMDB). */
	kind: 'top10' | 'popular';
	movies: LibraryItem[];
	shows: LibraryItem[];
};

type Service = (typeof SERVICES)[number];

/**
 * One service's shelf: the provider's weekly Top 10 if it has them (MDBList),
 * otherwise what's most popular on that service from TMDB (Trakt accounts).
 */
async function chart(
	s: Service,
	type: MediaType
): Promise<{ top10: boolean; items: LibraryItem[] }> {
	const top10 = await provider().streamingTop10(s.code, type);
	if (top10) return { top10: true, items: top10 };
	const popular = await getPopularOn(s.tmdb, type);
	return { top10: false, items: popular.map((c, i) => ({ ...toItem(c), rank: i + 1 })) };
}

/** This week's Top 10 (or most popular) films and shows for each service. */
export function getServiceCharts() {
	return cachedKept(sharedKey('charts'), CHART_TTL, () =>
		Promise.all(
			SERVICES.map(async (s): Promise<ServiceChart> => {
				const [movies, shows] = await Promise.all([chart(s, 'movie'), chart(s, 'show')]);
				return {
					code: s.code,
					name: s.name,
					kind: movies.top10 ? 'top10' : 'popular',
					movies: movies.items,
					shows: shows.items
				};
			})
		)
	);
}

// ---------------------------------------------------------------------------
// Filter shelves (customisable Discover, 0.6.0 step 3)
// ---------------------------------------------------------------------------

/**
 * A filter shelf's titles from TMDB (no tracking-provider requests). With
 * films and shows, the two take turns, so neither crowds out the other.
 */
export async function getFilterShelf(f: FilterSource, media: ShelfMedia): Promise<LibraryItem[]> {
	const [movies, shows] = await Promise.all([
		media === 'show' ? [] : getFiltered(f, 'movie'),
		media === 'movie' ? [] : getFiltered(f, 'show')
	]);
	const out: LibraryItem[] = [];
	for (let i = 0; i < Math.max(movies.length, shows.length); i++) {
		if (movies[i]) out.push(toItem(movies[i]));
		if (shows[i]) out.push(toItem(shows[i]));
	}
	return out;
}

// ---------------------------------------------------------------------------
// Hero banner
// ---------------------------------------------------------------------------

/** Fill in backdrop, overview and genres from TMDB (free, cached a day). */
export async function heroItems(candidates: LibraryItem[], count = 5) {
	const picked = candidates.slice(0, count);
	return Promise.all(
		picked.map(async (item) => {
			try {
				const t = await getTitle(item.type, item.tmdbId);
				return {
					...item,
					backdropPath: t.backdropPath ?? item.backdropPath ?? null,
					genres: t.genres,
					overview: t.overview
				};
			} catch {
				return { ...item, overview: '' };
			}
		})
	);
}
