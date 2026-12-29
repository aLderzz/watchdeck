/**
 * TMDB API v3 client (server-only).
 * Docs: https://developer.themoviedb.org — auth is the "API Read Access Token"
 * sent as a Bearer header (TMDB's recommended method).
 */
import * as env from '$app/env/private';
import { cached, DAY, HOUR, MINUTE, peek } from './cache';
import { cachedOnDisk } from './disk-cache';
import { ApiError, errorFromStatus, safeFetch } from './errors';
import { region } from './session';

const SERVICE = 'TMDB';
const BASE_URL = 'https://api.themoviedb.org/3/';

function token(): string {
	const t = env.TMDB_READ_TOKEN?.trim();
	if (!t) throw new ApiError(SERVICE, 'missing_key', 'TMDB_READ_TOKEN is not set in .env.');
	return t;
}

/** TMDB allows ~50 requests a second; Discover can fire a few hundred when cold. */
const MAX_CONCURRENT = 10;
let active = 0;
const waiting: (() => void)[] = [];

async function limited<T>(fn: () => Promise<T>): Promise<T> {
	if (active >= MAX_CONCURRENT) await new Promise<void>((r) => waiting.push(r));
	active++;
	try {
		return await fn();
	} finally {
		active--;
		waiting.shift()?.();
	}
}

function get<T>(path: string): Promise<T> {
	return limited(async () => {
		const url = new URL(path, BASE_URL);
		const res = await safeFetch(SERVICE, url, {
			headers: { Accept: 'application/json', Authorization: `Bearer ${token()}` }
		});
		if (!res.ok) throw errorFromStatus(SERVICE, res.status);
		return (await res.json()) as T;
	});
}

/** GET /3/authentication — confirms the token is valid. */
export function validateToken() {
	return cached('tmdb:auth', 5 * MINUTE, () =>
		get<{ success: boolean; status_message: string }>('authentication')
	);
}

export type TmdbImageConfig = {
	secure_base_url: string;
	poster_sizes: string[];
	backdrop_sizes: string[];
	profile_sizes: string[];
};

/** GET /3/configuration — image base URL and available sizes. Rarely changes. */
export function getImageConfig() {
	return cached('tmdb:config', DAY, async () => {
		const config = await get<{ images: TmdbImageConfig }>('configuration');
		return config.images;
	});
}

// ---------------------------------------------------------------------------
// Search and details (Phase 2)
// ---------------------------------------------------------------------------

import type { MediaType } from '#lib/media.ts';
import { GENRES, SERVICES, type FilterSource } from '#lib/shelves.ts';
export type { MediaType };
const tmdbPath = (type: MediaType) => (type === 'movie' ? 'movie' : 'tv');

/** One search hit, already normalised across movies and shows. */
export type SearchHit = {
	type: MediaType;
	id: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	overview: string;
};

type RawSearchItem = {
	id: number;
	profile_path?: string | null;
	known_for_department?: string;
	known_for?: { title?: string; name?: string }[];
	media_type?: string;
	title?: string;
	name?: string;
	release_date?: string;
	first_air_date?: string;
	poster_path?: string | null;
	overview?: string;
};

const yearOf = (date?: string) => (date ? Number(date.slice(0, 4)) || null : null);

function toHit(item: RawSearchItem, type: MediaType): SearchHit {
	return {
		type,
		id: item.id,
		title: item.title ?? item.name ?? 'Untitled',
		year: yearOf(item.release_date ?? item.first_air_date),
		posterPath: item.poster_path ?? null,
		overview: item.overview ?? ''
	};
}

/** A person in search results. */
export type PersonHit = {
	id: number;
	name: string;
	profilePath: string | null;
	/** e.g. "Acting", "Directing". */
	knownFor: string | null;
	knownForTitles: string[];
};

/**
 * Search TMDB. `kind` 'all' uses /search/multi and drops people.
 * TMDB has no daily cap (unlike MDBList), so search costs nothing against it.
 */
export function search(query: string, kind: 'all' | MediaType) {
	const q = query.trim().toLowerCase();
	return cached(`tmdb:search:v2:${kind}:${q}`, HOUR, async () => {
		const endpoint = kind === 'all' ? 'search/multi' : `search/${tmdbPath(kind)}`;
		const params = new URLSearchParams({ query: q, include_adult: 'false', page: '1' });
		const res = await get<{ results: RawSearchItem[]; total_results: number }>(
			`${endpoint}?${params}`
		);
		const hits = res.results.flatMap((item): SearchHit[] => {
			const type: MediaType | null =
				kind !== 'all'
					? kind
					: item.media_type === 'movie'
						? 'movie'
						: item.media_type === 'tv'
							? 'show'
							: null;
			return type ? [toHit(item, type)] : [];
		});
		const people: PersonHit[] = res.results
			.filter((item) => item.media_type === 'person')
			.map((p) => ({
				id: p.id,
				name: p.name ?? 'Unknown',
				profilePath: p.profile_path ?? null,
				knownFor: p.known_for_department ?? null,
				knownForTitles: (p.known_for ?? []).map((t) => t.title ?? t.name ?? '').filter(Boolean)
			}));
		return { hits, people, total: res.total_results };
	});
}

export type CastMember = {
	id: number;
	name: string;
	character: string;
	profilePath: string | null;
};

export type Provider = { id: number; name: string; logoPath: string | null };

/** Everything a detail page needs from TMDB, the same shape for movies and shows. */
export type TitleDetails = {
	type: MediaType;
	id: number;
	imdbId: string | null;
	title: string;
	tagline: string;
	year: number | null;
	/** Minutes: film length, or typical episode length for shows. */
	runtime: number | null;
	genres: string[];
	certification: string | null;
	overview: string;
	posterPath: string | null;
	backdropPath: string | null;
	/** TMDB user rating, 0–10, or null if too few votes to mean anything. */
	rating: { value: number; votes: number } | null;
	/** YouTube URL of the official trailer, if TMDB has one. */
	trailerUrl: string | null;
	/** Shows only, e.g. "3 seasons · Ended". */
	showInfo: string | null;
	cast: CastMember[];
	/** Directors (films) or creators (shows). */
	crew: { id: number; name: string; job: string }[];
	/** Film release or first air date (YYYY-MM-DD). */
	releaseDate: string | null;
	/** Shows only: regular seasons (specials left out), in order. */
	seasons: SeasonInfo[];
	/** Subscription services only; rent and buy are left out (Phase 12). */
	streaming: { link: string | null; flatrate: Provider[] };
	recommendations: SearchHit[];
};

type RawProvider = { provider_id: number; provider_name: string; logo_path: string | null };
type RawProviders = {
	results: Record<string, { link?: string; flatrate?: RawProvider[] }>;
};
type RawCast = {
	id: number;
	name: string;
	character?: string;
	roles?: { character: string }[];
	profile_path: string | null;
};

/**
 * TMDB lists someone once per part, so an actor with two parts comes twice.
 * Show them once with both ("Twin A / Twin B"): the lists on screen are keyed
 * by person, and a repeated key stops the page.
 */
function toCast(raw: RawCast[]): CastMember[] {
	const people = new Map<number, CastMember>();
	for (const c of raw) {
		const character = c.character ?? c.roles?.[0]?.character ?? '';
		const known = people.get(c.id);
		if (!known) {
			people.set(c.id, { id: c.id, name: c.name, character, profilePath: c.profile_path });
		} else if (character && !known.character.split(' / ').includes(character)) {
			known.character = [known.character, character].filter(Boolean).join(' / ');
		}
	}
	return [...people.values()];
}

type RawDetails = {
	id: number;
	title?: string;
	name?: string;
	tagline?: string;
	release_date?: string;
	first_air_date?: string;
	runtime?: number | null;
	episode_run_time?: number[];
	genres: { name: string }[];
	overview: string;
	poster_path: string | null;
	backdrop_path: string | null;
	imdb_id?: string | null;
	number_of_seasons?: number;
	seasons?: {
		season_number: number;
		name: string;
		episode_count: number;
		air_date: string | null;
	}[];
	status?: string;
	external_ids?: { imdb_id?: string | null };
	credits?: { cast: RawCast[]; crew?: { id: number; name: string; job: string }[] };
	created_by?: { id: number; name: string }[];
	aggregate_credits?: { cast: RawCast[] };
	release_dates?: {
		results: { iso_3166_1: string; release_dates: { certification: string }[] }[];
	};
	content_ratings?: { results: { iso_3166_1: string; rating: string }[] };
	'watch/providers'?: RawProviders;
	recommendations?: { results: RawSearchItem[] };
	vote_average?: number;
	vote_count?: number;
	videos?: { results: RawVideo[] };
};

type RawVideo = { key: string; site: string; type: string; official: boolean };

/** Prefer an official YouTube trailer, then any YouTube trailer, then a teaser. */
function trailerOf(raw: RawDetails): string | null {
	const youtube = (raw.videos?.results ?? []).filter((v) => v.site === 'YouTube');
	const pick =
		youtube.find((v) => v.type === 'Trailer' && v.official) ??
		youtube.find((v) => v.type === 'Trailer') ??
		youtube.find((v) => v.type === 'Teaser');
	return pick ? `https://www.youtube.com/watch?v=${pick.key}` : null;
}

/** Ignore ratings from a handful of votes. */
const MIN_VOTES = 10;

const toProviders = (list?: RawProvider[]): Provider[] =>
	(list ?? []).map((p) => ({ id: p.provider_id, name: p.provider_name, logoPath: p.logo_path }));

function certificationOf(raw: RawDetails, country: string): string | null {
	if (raw.release_dates) {
		const region = raw.release_dates.results.find((r) => r.iso_3166_1 === country);
		return region?.release_dates.find((d) => d.certification)?.certification || null;
	}
	return raw.content_ratings?.results.find((r) => r.iso_3166_1 === country)?.rating || null;
}

/** Shape TMDB's answer for one viewer: certificate and providers depend on their region. */
function normalise(raw: RawDetails, type: MediaType, country: string): TitleDetails {
	const cast = (raw.credits?.cast ?? raw.aggregate_credits?.cast ?? []).slice(0, 15);
	const providers = raw['watch/providers']?.results[country];
	const seasons = raw.number_of_seasons;
	return {
		type,
		id: raw.id,
		imdbId: raw.imdb_id ?? raw.external_ids?.imdb_id ?? null,
		title: raw.title ?? raw.name ?? 'Untitled',
		tagline: raw.tagline ?? '',
		year: yearOf(raw.release_date ?? raw.first_air_date),
		releaseDate: raw.release_date || raw.first_air_date || null,
		seasons: (raw.seasons ?? [])
			.filter((s) => s.season_number > 0 && s.episode_count > 0)
			.map((s) => ({
				number: s.season_number,
				name: s.name,
				episodeCount: s.episode_count,
				airDate: s.air_date
			})),
		runtime: raw.runtime || raw.episode_run_time?.[0] || null,
		genres: raw.genres.map((g) => g.name),
		certification: certificationOf(raw, country),
		overview: raw.overview,
		posterPath: raw.poster_path,
		backdropPath: raw.backdrop_path,
		rating:
			raw.vote_average && (raw.vote_count ?? 0) >= MIN_VOTES
				? { value: Math.round(raw.vote_average * 10) / 10, votes: raw.vote_count ?? 0 }
				: null,
		trailerUrl: trailerOf(raw),
		showInfo:
			type === 'show' && seasons
				? `${seasons} season${seasons === 1 ? '' : 's'}${raw.status ? ` · ${raw.status}` : ''}`
				: null,
		cast: toCast(cast),
		crew:
			type === 'movie'
				? (raw.credits?.crew ?? [])
						.filter((c) => c.job === 'Director')
						.map((c) => ({ id: c.id, name: c.name, job: 'Director' }))
				: (raw.created_by ?? []).map((c) => ({ id: c.id, name: c.name, job: 'Creator' })),
		streaming: {
			link: providers?.link ?? null,
			flatrate: toProviders(providers?.flatrate)
		},
		recommendations: (raw.recommendations?.results ?? []).slice(0, 12).map((r) => toHit(r, type))
	};
}

const rawKey = (type: MediaType, id: number) => `tmdb:raw:v1:${type}:${id}`;

/**
 * Movie or show details with credits, certificate, providers and
 * recommendations in one request (TMDB's append_to_response).
 */
function fetchRaw(type: MediaType, id: number): Promise<RawDetails> {
	const extras =
		type === 'movie'
			? 'credits,release_dates,watch/providers,recommendations,videos'
			: 'aggregate_credits,content_ratings,watch/providers,recommendations,external_ids,videos';
	return get<RawDetails>(`${tmdbPath(type)}/${id}?append_to_response=${extras}`);
}

/** A title's details: TMDB's answer is cached once for everyone and shaped per region on each read. */
export async function getTitle(type: MediaType, id: number): Promise<TitleDetails> {
	const raw = await cached(rawKey(type, id), DAY, () => fetchRaw(type, id));
	return normalise(raw, type, region());
}

/** A title for a caller that holds it itself (now-info.ts): uses the cache but doesn't add to it. */
export async function getTitleOnce(type: MediaType, id: number): Promise<TitleDetails> {
	const raw = await (peek<RawDetails>(rawKey(type, id)) ?? fetchRaw(type, id));
	return normalise(raw, type, region());
}

// ---------------------------------------------------------------------------
// Taste data for Discover (Phase 4): small per-title "facts", collections
// and people. All kept on disk, so each title costs one TMDB call a fortnight.
// ---------------------------------------------------------------------------

const FACTS_STORE = 'tmdb-facts';
const FACTS_TTL = 14 * DAY;
const PEOPLE_STORE = 'tmdb-people';

/** A title TMDB suggests or credits, with enough to rank and show it. */
export type Candidate = {
	type: MediaType;
	id: number;
	title: string;
	year: number | null;
	/** Full release or first-air date, if known. */
	date: string | null;
	posterPath: string | null;
	backdropPath: string | null;
	genres: string[];
	vote: number;
	votes: number;
	/** TMDB popularity (hype), when the source has it. */
	popularity?: number;
};

/** What a watched title tells us about your taste. */
export type TitleFacts = {
	type: MediaType;
	id: number;
	title: string;
	genres: string[];
	collection: { id: number; name: string } | null;
	/** Directors/creators first, then the top-billed cast. */
	people: { id: number; name: string; role: 'director' | 'creator' | 'cast' }[];
	recommendations: Candidate[];
};

type RawCandidate = RawSearchItem & {
	media_type?: string;
	backdrop_path?: string | null;
	genre_ids?: number[];
	vote_average?: number;
	vote_count?: number;
	popularity?: number;
};

/** TMDB genre id → name, for both films and TV (cached a day). */
function genreNames() {
	return cached('tmdb:genres', DAY, async () => {
		const [movie, tv] = await Promise.all([
			get<{ genres: { id: number; name: string }[] }>('genre/movie/list'),
			get<{ genres: { id: number; name: string }[] }>('genre/tv/list')
		]);
		return new Map([...movie.genres, ...tv.genres].map((g) => [g.id, g.name]));
	});
}

function toCandidate(raw: RawCandidate, type: MediaType, names: Map<number, string>): Candidate {
	const date = raw.release_date || raw.first_air_date || null;
	return {
		type,
		id: raw.id,
		title: raw.title ?? raw.name ?? 'Untitled',
		year: yearOf(date ?? undefined),
		date,
		posterPath: raw.poster_path ?? null,
		backdropPath: raw.backdrop_path ?? null,
		genres: (raw.genre_ids ?? []).flatMap((id) => names.get(id) ?? []),
		vote: raw.vote_average ?? 0,
		votes: raw.vote_count ?? 0,
		popularity: raw.popularity ?? 0
	};
}

type RawFacts = {
	id: number;
	title?: string;
	name?: string;
	genres: { name: string }[];
	belongs_to_collection?: { id: number; name: string } | null;
	created_by?: { id: number; name: string }[];
	credits?: { cast: RawCast[]; crew: { id: number; name: string; job: string }[] };
	aggregate_credits?: { cast: RawCast[] };
	recommendations?: { results: RawCandidate[] };
};

/** Genres, collection, key people and recommendations for one title. */
export function getFacts(type: MediaType, id: number): Promise<TitleFacts> {
	return cachedOnDisk(FACTS_STORE, `${type}:${id}`, FACTS_TTL, async () => {
		const extras =
			type === 'movie' ? 'credits,recommendations' : 'aggregate_credits,recommendations';
		const [raw, names] = await Promise.all([
			get<RawFacts>(`${tmdbPath(type)}/${id}?append_to_response=${extras}`),
			genreNames()
		]);
		const leads: TitleFacts['people'] =
			type === 'movie'
				? (raw.credits?.crew ?? [])
						.filter((c) => c.job === 'Director')
						.map((c) => ({ id: c.id, name: c.name, role: 'director' as const }))
				: (raw.created_by ?? []).map((c) => ({ id: c.id, name: c.name, role: 'creator' as const }));
		const cast = (raw.credits?.cast ?? raw.aggregate_credits?.cast ?? [])
			.slice(0, 5)
			.map((c) => ({ id: c.id, name: c.name, role: 'cast' as const }));
		return {
			type,
			id,
			title: raw.title ?? raw.name ?? 'Untitled',
			genres: raw.genres.map((g) => g.name),
			collection: raw.belongs_to_collection
				? { id: raw.belongs_to_collection.id, name: raw.belongs_to_collection.name }
				: null,
			people: [...leads, ...cast],
			recommendations: (raw.recommendations?.results ?? []).map((r) => toCandidate(r, type, names))
		};
	});
}

/** Just a title's poster path (e.g. a show's poster for an episode in History). */
export function getPosterPath(type: MediaType, id: number): Promise<string | null> {
	return cachedOnDisk(FACTS_STORE, `poster:${type}:${id}`, FACTS_TTL, async () => {
		const raw = await get<{ poster_path: string | null }>(`${tmdbPath(type)}/${id}`);
		return raw.poster_path ?? null;
	});
}

/** The films in a TMDB collection (e.g. "Dune Collection"), in release order. */
export function getCollection(id: number) {
	return cachedOnDisk(FACTS_STORE, `collection:${id}`, 7 * DAY, async () => {
		const [raw, names] = await Promise.all([
			get<{ name: string; parts: RawCandidate[] }>(`collection/${id}`),
			genreNames()
		]);
		const parts = raw.parts
			.map((p) => toCandidate(p, 'movie', names))
			.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
		return { name: raw.name, parts };
	});
}

/** Talk, news, reality and documentary appearances aren't "their work". */
const NOT_WORK_GENRES = new Set([10767, 10763, 10764, 99]);

type RawCredit = RawCandidate & { job?: string; episode_count?: number; character?: string };

/**
 * A person's films and shows as director, creator or cast, plus their track
 * record: the average TMDB rating of what they directed or created (cached a week).
 */
export function getPersonWork(id: number) {
	return cachedOnDisk(PEOPLE_STORE, `person:v2:${id}`, 7 * DAY, async () => {
		const [raw, names] = await Promise.all([
			get<{
				name: string;
				profile_path: string | null;
				combined_credits: { cast: RawCredit[]; crew: RawCredit[] };
			}>(`person/${id}?append_to_response=combined_credits`),
			genreNames()
		]);
		const typeOf = (c: RawCredit): MediaType | null =>
			c.media_type === 'movie' ? 'movie' : c.media_type === 'tv' ? 'show' : null;
		const real = (c: RawCredit) => !(c.genre_ids ?? []).some((g) => NOT_WORK_GENRES.has(g));
		const acted = raw.combined_credits.cast.filter(
			(c) =>
				real(c) &&
				!/\b(self|himself|herself|themselves)\b/i.test(c.character ?? '') &&
				// A guest spot in a long series isn't really their show.
				(c.media_type !== 'tv' || (c.episode_count ?? 0) >= 3)
		);
		const made = raw.combined_credits.crew.filter(
			(c) => real(c) && (c.job === 'Director' || c.job === 'Creator')
		);
		const seen = new Set<string>();
		const work: Candidate[] = [];
		for (const c of [...made, ...acted]) {
			const type = typeOf(c);
			if (!type || seen.has(`${type}:${c.id}`)) continue;
			seen.add(`${type}:${c.id}`);
			work.push(toCandidate(c, type, names));
		}
		const rated = made
			.map((c) => toCandidate(c, typeOf(c) ?? 'movie', names))
			.filter((c) => c.votes >= (c.type === 'movie' ? 200 : 50));
		const trackRecord =
			rated.length >= 2 ? rated.reduce((sum, c) => sum + c.vote, 0) / rated.length : null;
		return { name: raw.name, profilePath: raw.profile_path, work, trackRecord };
	});
}

/**
 * The most popular films and new shows due out in the next year (TMDB
 * discover, two pages each). New shows only: first air date in the future,
 * so new seasons of existing shows never appear.
 */
export function getUpcoming(type: MediaType) {
	return cached(`tmdb:upcoming:${type}`, 12 * HOUR, async () => {
		const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
		const field = type === 'movie' ? 'primary_release_date' : 'first_air_date';
		const pages = await Promise.all(
			[1, 2].map(async (page) => {
				const params = new URLSearchParams({
					[`${field}.gte`]: day(1),
					[`${field}.lte`]: day(365),
					sort_by: 'popularity.desc',
					include_adult: 'false',
					page: String(page)
				});
				const [res, names] = await Promise.all([
					get<{ results: RawCandidate[] }>(`discover/${tmdbPath(type)}?${params}`),
					genreNames()
				]);
				return res.results
					.filter((r) => !(r.genre_ids ?? []).some((g) => NOT_WORK_GENRES.has(g)))
					.map((r) => toCandidate(r, type, names));
			})
		);
		return pages.flat();
	});
}

// ---------------------------------------------------------------------------
// Person pages (Phase 5)
// ---------------------------------------------------------------------------

export type Department = 'Acting' | 'Directing' | 'Writing';

/** One title in a person's filmography, with every role they had in it. */
export type PersonCredit = {
	type: MediaType;
	id: number;
	title: string;
	year: number | null;
	date: string | null;
	posterPath: string | null;
	vote: number;
	votes: number;
	popularity: number;
	/** e.g. "Walter White · 62 eps", "Director", "Screenplay". */
	roles: string[];
	departments: Department[];
};

export type PersonDetails = {
	id: number;
	name: string;
	profilePath: string | null;
	knownFor: string | null;
	birthday: string | null;
	deathday: string | null;
	placeOfBirth: string | null;
	biography: string;
	credits: PersonCredit[];
};

type RawPersonCredit = RawCredit & {
	department?: string;
	popularity?: number;
};

/**
 * A person's details and filmography (TMDB, cached a day). Talk shows,
 * news, reality and documentary appearances, cameos as themselves and
 * one-episode guest spots are left out; so is producing.
 */
export function getPerson(id: number): Promise<PersonDetails> {
	return cached(`tmdb:person:v2:${id}`, DAY, () => fetchPerson(id));
}

/** The same, asked live and not kept (Now playing's actor screen). */
export async function fetchPerson(id: number): Promise<PersonDetails> {
	const raw = await get<{
		id: number;
		name: string;
		profile_path: string | null;
		known_for_department?: string;
		birthday?: string | null;
		deathday?: string | null;
		place_of_birth?: string | null;
		biography?: string;
		combined_credits: { cast: RawPersonCredit[]; crew: RawPersonCredit[] };
	}>(`person/${id}?append_to_response=combined_credits`);

	const byTitle = new Map<string, PersonCredit>();
	const add = (c: RawPersonCredit, department: Department, role: string) => {
		const type: MediaType | null =
			c.media_type === 'movie' ? 'movie' : c.media_type === 'tv' ? 'show' : null;
		if (!type || (c.genre_ids ?? []).some((g) => NOT_WORK_GENRES.has(g))) return;
		const key = `${type}-${c.id}`;
		let credit = byTitle.get(key);
		if (!credit) {
			const date = c.release_date || c.first_air_date || null;
			credit = {
				type,
				id: c.id,
				title: c.title ?? c.name ?? 'Untitled',
				year: yearOf(date ?? undefined),
				date,
				posterPath: c.poster_path ?? null,
				vote: c.vote_average ?? 0,
				votes: c.vote_count ?? 0,
				popularity: c.popularity ?? 0,
				roles: [],
				departments: []
			};
			byTitle.set(key, credit);
		}
		if (role && !credit.roles.includes(role)) credit.roles.push(role);
		if (!credit.departments.includes(department)) credit.departments.push(department);
	};

	for (const c of raw.combined_credits.cast) {
		if (/\b(self|himself|herself|themselves)\b/i.test(c.character ?? '')) continue;
		if (c.media_type === 'tv' && (c.episode_count ?? 0) < 2) continue;
		const eps = c.media_type === 'tv' && c.episode_count ? ` · ${c.episode_count} eps` : '';
		add(c, 'Acting', c.character ? `${c.character}${eps}` : eps.slice(3));
	}
	for (const c of raw.combined_credits.crew) {
		if (c.media_type === 'tv' && (c.episode_count ?? 0) < 2) continue; // one-off episodes
		if (c.job === 'Director') add(c, 'Directing', 'Director');
		else if (c.department === 'Writing' || c.job === 'Creator') add(c, 'Writing', c.job ?? '');
	}

	return {
		id: raw.id,
		name: raw.name,
		profilePath: raw.profile_path,
		knownFor: raw.known_for_department ?? null,
		birthday: raw.birthday ?? null,
		deathday: raw.deathday ?? null,
		placeOfBirth: raw.place_of_birth ?? null,
		biography: raw.biography ?? '',
		// Drop placeholder entries with neither a date nor a poster.
		credits: [...byTitle.values()].filter((c) => c.date || c.posterPath)
	};
}

// ---------------------------------------------------------------------------
// Seasons and episodes (Phase 6 episode ticks)
// ---------------------------------------------------------------------------

export type SeasonInfo = {
	number: number;
	name: string;
	episodeCount: number;
	airDate: string | null;
};

export type Episode = {
	/** TMDB episode id. */
	id: number;
	season: number;
	number: number;
	name: string;
	airDate: string | null;
	runtime: number | null;
	/** Episode pages (0.7.0): synopsis and still for the season list and Next up card. */
	overview: string;
	stillPath: string | null;
	/** TMDB user rating, 0–10, or null if too few votes. */
	rating: { value: number; votes: number } | null;
};

/** Everything the episode page needs (0.7.0). */
export type EpisodeDetails = Episode & {
	directors: { id: number; name: string }[];
	writers: { id: number; name: string }[];
	guestStars: CastMember[];
};

type RawEpisode = {
	id: number;
	season_number: number;
	episode_number: number;
	name: string;
	air_date: string | null;
	runtime: number | null;
	overview?: string;
	still_path?: string | null;
	vote_average?: number;
	vote_count?: number;
};

/**
 * Episodes get far fewer votes than whole shows, so a lower bar than
 * MIN_VOTES: a handful of votes is still a rough guide for one episode.
 */
const episodeKey = (showId: number, season: number, number: number) =>
	`tmdb:episode:v1:${showId}:${season}:${number}`;

const guestStarsOf = (raw: { guest_stars?: RawCast[] }): CastMember[] =>
	toCast((raw.guest_stars ?? []).slice(0, 20));

const MIN_EPISODE_VOTES = 5;

function toEpisode(e: RawEpisode): Episode {
	return {
		id: e.id,
		season: e.season_number,
		number: e.episode_number,
		name: e.name,
		airDate: e.air_date || null,
		runtime: e.runtime,
		overview: e.overview ?? '',
		stillPath: e.still_path ?? null,
		rating:
			e.vote_average && (e.vote_count ?? 0) >= MIN_EPISODE_VOTES
				? { value: Math.round(e.vote_average * 10) / 10, votes: e.vote_count ?? 0 }
				: null
	};
}

/**
 * Episode lists for a show's seasons. TMDB allows 20 appended seasons per
 * request, so most shows take one call. Cached 12 hours (new episodes get
 * dates and titles as they near air).
 */
export function getEpisodes(showId: number, seasons: number[]) {
	// v3 (0.7.0): episodes carry their synopsis, still and rating.
	return cached(`tmdb:episodes:v3:${showId}:${seasons.join(',')}`, 12 * HOUR, async () => {
		const chunks: number[][] = [];
		for (let i = 0; i < seasons.length; i += 20) chunks.push(seasons.slice(i, i + 20));
		type RawSeason = { episodes?: RawEpisode[] };
		const responses = await Promise.all(
			chunks.map((chunk) =>
				get<Record<string, RawSeason>>(
					`tv/${showId}?append_to_response=${chunk.map((n) => `season/${n}`).join(',')}`
				)
			)
		);
		const bySeason: Record<number, Episode[]> = {};
		for (const res of responses) {
			for (const n of seasons) {
				const raw = res[`season/${n}`];
				if (!raw) continue;
				bySeason[n] = (raw.episodes ?? []).map(toEpisode);
			}
		}
		return bySeason;
	});
}

/**
 * One episode with its crew and guest stars (episode pages, 0.7.0). The
 * season lists above leave these out: guest stars for every episode of a
 * long show would make the show page heavy. Cached 12 hours.
 */
export function getEpisodeDetails(showId: number, season: number, number: number) {
	return cached(episodeKey(showId, season, number), 12 * HOUR, async () => {
		const raw = await get<
			RawEpisode & {
				crew?: { id: number; name: string; job: string }[];
				guest_stars?: RawCast[];
			}
		>(`tv/${showId}/season/${season}/episode/${number}`);
		const crew = raw.crew ?? [];
		// One person can be listed twice (e.g. "Writer" and "Story"), so keep the first of each.
		const people = (jobs: string[]) => {
			const seen = new Set<number>();
			return crew
				.filter((c) => jobs.includes(c.job) && !seen.has(c.id) && seen.add(c.id))
				.map((c) => ({ id: c.id, name: c.name }));
		};
		const details: EpisodeDetails = {
			...toEpisode(raw),
			directors: people(['Director']),
			writers: people(['Writer', 'Teleplay', 'Story', 'Screenplay']),
			guestStars: guestStarsOf(raw)
		};
		return details;
	});
}

// ---------------------------------------------------------------------------
// Regions (Phase 7): the countries TMDB has streaming data for, for Settings.
// ---------------------------------------------------------------------------

export type Region = { code: string; name: string };

export function getRegions(): Promise<Region[]> {
	return cached('tmdb:regions', DAY, async () => {
		const data = await get<{ results: { iso_3166_1: string; english_name: string }[] }>(
			'watch/providers/regions'
		);
		return data.results
			.map((r) => ({ code: r.iso_3166_1, name: r.english_name }))
			.toSorted((a, b) => a.name.localeCompare(b.name));
	});
}

// ---------------------------------------------------------------------------
// Popular on a streaming service (Trakt integration)
// ---------------------------------------------------------------------------

/**
 * The most popular titles on one streaming service in your region right now
 * (TMDB discover, filtered by "where to watch", which JustWatch supplies to
 * TMDB). Trakt accounts get these in place of MDBList's weekly Top 10s, which
 * Trakt has no equivalent of. `providers` is TMDB's provider id, or several
 * joined with "|" (e.g. Prime Video has two). Cached 12 hours.
 */
export function getPopularOn(providers: string, type: MediaType, count = 10) {
	const where = region();
	return cached(`tmdb:popular-on:${providers}:${type}:${where}`, 12 * HOUR, async () => {
		const params = new URLSearchParams({
			with_watch_providers: providers,
			watch_region: where,
			with_watch_monetization_types: 'flatrate',
			sort_by: 'popularity.desc',
			include_adult: 'false'
		});
		const [res, names] = await Promise.all([
			get<{ results: RawCandidate[] }>(`discover/${tmdbPath(type)}?${params}`),
			genreNames()
		]);
		return res.results
			.filter((r) => !(r.genre_ids ?? []).some((g) => NOT_WORK_GENRES.has(g)))
			.slice(0, count)
			.map((r) => toCandidate(r, type, names));
	});
}

// ---------------------------------------------------------------------------
// Filter shelves (customisable Discover, 0.6.0 step 3)
// ---------------------------------------------------------------------------

/**
 * Titles matching a filter shelf's genre, decade and streaming service, from
 * TMDB discover (three pages, up to 60). Cached 12 hours, per region when a
 * service is set (what's on a service depends on the country).
 */
export function getFiltered(f: FilterSource, type: MediaType): Promise<Candidate[]> {
	const genre = GENRES.find((g) => g.key === f.genre);
	const genreId = genre ? (type === 'movie' ? genre.movie : genre.tv) : null;
	// TV has no genre to match (e.g. Horror): no shows on this shelf.
	if (genre && genreId === null) return Promise.resolve([]);
	const where = f.service ? region() : '';
	const key = `tmdb:filter:v1:${type}:${f.genre}:${f.decade}:${f.service}:${f.sort}:${where}`;

	return cached(key, 12 * HOUR, async () => {
		const field = type === 'movie' ? 'primary_release_date' : 'first_air_date';
		const today = new Date().toISOString().slice(0, 10);
		const params: Record<string, string> = { include_adult: 'false' };
		if (genreId !== null) params.with_genres = String(genreId);
		if (f.decade) {
			params[`${field}.gte`] = `${f.decade}-01-01`;
			params[`${field}.lte`] = `${f.decade + 9}-12-31`;
		}
		const service = SERVICES.find((s) => s.code === f.service);
		if (service) {
			params.with_watch_providers = service.tmdb;
			params.watch_region = where;
			params.with_watch_monetization_types = 'flatrate';
		}
		if (f.sort === 'top-rated') {
			params.sort_by = 'vote_average.desc';
			// Enough votes that a handful of 10s can't top the list.
			params['vote_count.gte'] = type === 'movie' ? '300' : '150';
		} else if (f.sort === 'newest') {
			params.sort_by = `${field}.desc`;
			// Out already, and noticed by someone.
			params[`${field}.lte`] =
				f.decade && f.decade + 9 < Number(today.slice(0, 4)) ? `${f.decade + 9}-12-31` : today;
			params['vote_count.gte'] = '10';
		} else {
			params.sort_by = 'popularity.desc';
		}

		// Talk shows, news and the like aren't what anyone browses for, but
		// keep the chosen genre (Documentary is one of them).
		const skip = new Set([...NOT_WORK_GENRES].filter((g) => g !== genreId));
		const [names, ...pages] = await Promise.all([
			genreNames(),
			...[1, 2, 3].map((page) =>
				get<{ results: RawCandidate[] }>(
					`discover/${tmdbPath(type)}?${new URLSearchParams({ ...params, page: String(page) })}`
				)
			)
		]);
		const seen = new Set<number>();
		return pages
			.flatMap((p) => p.results)
			.filter((r) => !seen.has(r.id) && seen.add(r.id))
			.filter((r) => !(r.genre_ids ?? []).some((g) => skip.has(g)))
			.map((r) => toCandidate(r, type, names));
	});
}

/** An episode's guest stars, asked live and not kept (Now playing's cast list). */
export async function fetchGuestStars(
	showId: number,
	season: number,
	number: number
): Promise<CastMember[]> {
	const known = await peek<EpisodeDetails>(episodeKey(showId, season, number));
	if (known) return known.guestStars;
	return guestStarsOf(
		await get<{ guest_stars?: RawCast[] }>(`tv/${showId}/season/${season}/episode/${number}`)
	);
}
