/**
 * Discover shelves you can arrange yourself (customisable Discover, 0.6.0).
 *
 * A layout is the ordered list of shelves on Discover. Each shelf says where
 * its titles come from (`source`) and how to show them (name, films/shows,
 * hide watched…). The layout is saved per account on the box (see
 * server/layouts.ts), so it follows you to every phone.
 *
 * This file is shared by the server (validation, defaults) and the editor
 * page (labels), so it holds no server-only code.
 */

/**
 * The streaming services with a chart shelf, by JustWatch provider code
 * (MDBList's Top 10s), and TMDB's provider ids for the same services (the
 * "Popular on" shelves Trakt accounts get instead).
 */
export const SERVICES = [
	{ code: 'nfx', tmdb: '8', name: 'Netflix' },
	{ code: 'amp', tmdb: '9|119', name: 'Prime Video' },
	{ code: 'dnp', tmdb: '337', name: 'Disney+' },
	{ code: 'atp', tmdb: '350', name: 'Apple TV+' },
	{ code: 'ntv', tmdb: '39', name: 'NOW' },
	{ code: 'pmp', tmdb: '531', name: 'Paramount+' }
] as const;

export type ServiceCode = (typeof SERVICES)[number]['code'];

/** The services whose public lists you can find (public lists, 0.6.0 step 2). */
export type ListService = 'trakt' | 'mdblist';
export const LIST_SERVICE_NAMES: Record<ListService, string> = {
	trakt: 'Trakt',
	mdblist: 'MDBList'
};

/** A public list found by search, in the charts of lists, or from a pasted link. */
export type PublicList = {
	service: ListService;
	id: number;
	name: string;
	owner: string;
	itemCount: number;
	likes: number;
	description: string;
};

/**
 * Genres for filter shelves (0.6.0 step 3). TMDB numbers film and TV genres
 * differently, and TV has fewer (no Horror or Thriller, and "Sci-Fi &
 * Fantasy" is one genre), so each has both ids; null means TV has no match
 * and the shelf shows films only.
 */
export const GENRES = [
	{ key: 'action', name: 'Action', movie: 28, tv: 10759 },
	{ key: 'adventure', name: 'Adventure', movie: 12, tv: 10759 },
	{ key: 'animation', name: 'Animation', movie: 16, tv: 16 },
	{ key: 'comedy', name: 'Comedy', movie: 35, tv: 35 },
	{ key: 'crime', name: 'Crime', movie: 80, tv: 80 },
	{ key: 'documentary', name: 'Documentary', movie: 99, tv: 99 },
	{ key: 'drama', name: 'Drama', movie: 18, tv: 18 },
	{ key: 'family', name: 'Family', movie: 10751, tv: 10751 },
	{ key: 'fantasy', name: 'Fantasy', movie: 14, tv: 10765 },
	{ key: 'history', name: 'History', movie: 36, tv: null },
	{ key: 'horror', name: 'Horror', movie: 27, tv: null },
	{ key: 'mystery', name: 'Mystery', movie: 9648, tv: 9648 },
	{ key: 'romance', name: 'Romance', movie: 10749, tv: null },
	{ key: 'sci-fi', name: 'Sci-fi', movie: 878, tv: 10765 },
	{ key: 'thriller', name: 'Thriller', movie: 53, tv: null },
	{ key: 'war', name: 'War', movie: 10752, tv: 10768 },
	{ key: 'western', name: 'Western', movie: 37, tv: 37 }
] as const;
export type GenreKey = (typeof GENRES)[number]['key'];

/** Decades for filter shelves, newest first (1950 means the 1950s). */
export const DECADES = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930, 1920] as const;
export type Decade = (typeof DECADES)[number];

export const SORTS = [
	{ key: 'popular', name: 'Popular' },
	{ key: 'top-rated', name: 'Top rated' },
	{ key: 'newest', name: 'Newest' }
] as const;
export type FilterSort = (typeof SORTS)[number]['key'];

/** A shelf built from TMDB's discover filters: any mix of genre, decade and service. */
export type FilterSource = {
	kind: 'filter';
	genre: GenreKey | null;
	decade: Decade | null;
	service: ServiceCode | null;
	sort: FilterSort;
};

/** Where a shelf's titles come from. */
export type ShelfSource =
	| { kind: 'top-picks' }
	/** The streaming charts, with a row of buttons to switch service. */
	| { kind: 'services' }
	/** One service's chart, fixed. */
	| { kind: 'service'; service: ServiceCode }
	| { kind: 'trending' }
	| { kind: 'most-watched' }
	| { kind: 'anticipated' }
	/** One of your own lists, or a list you've liked, on your tracking service. */
	| { kind: 'list'; id: number; name: string; owner: string }
	/** Anyone's public list on Trakt or MDBList, whichever service you track with. */
	| { kind: 'public-list'; service: ListService; id: number; name: string; owner: string }
	| FilterSource;

/** Films, shows, or both. On a chart shelf, "both" shows a Films/Shows switch. */
export type ShelfMedia = 'both' | 'movie' | 'show';

export const LIMITS = [10, 20, 30, 50] as const;
export type ShelfLimit = (typeof LIMITS)[number];

export type ShelfConfig = {
	/** Stable id, so the browser can remember each shelf's switches. */
	id: string;
	source: ShelfSource;
	/** Your own name for the shelf, or null for the default one. */
	title: string | null;
	media: ShelfMedia;
	hideWatched: boolean;
	hideWatchlisted: boolean;
	/** How many titles to show at most. */
	limit: ShelfLimit;
};

export type Layout = { v: 1; shelves: ShelfConfig[] };

/** Each list shelf costs a request every 6 hours; this keeps Discover quick and cheap. */
export const MAX_SHELVES = 20;
export const MAX_TITLE = 60;

/** Chart shelves come as a films list and a shows list, rather than one mixed list. */
export const isChart = (s: ShelfSource) =>
	s.kind === 'services' ||
	s.kind === 'service' ||
	s.kind === 'trending' ||
	s.kind === 'most-watched';

const serviceName = (code: string) => SERVICES.find((s) => s.code === code)?.name ?? code;

/** "Top rated Crime films from the 1990s on Netflix". */
function filterTitle(f: FilterSource, media: ShelfMedia): string {
	const sort = SORTS.find((s) => s.key === f.sort)?.name ?? 'Popular';
	const genre = GENRES.find((g) => g.key === f.genre)?.name;
	const what = media === 'movie' ? 'films' : media === 'show' ? 'shows' : '';
	return [
		genre ? `${sort} ${genre}` : sort,
		what || (genre ? '' : 'titles'),
		f.decade ? `from the ${f.decade}s` : '',
		f.service ? `on ${serviceName(f.service)}` : ''
	]
		.filter(Boolean)
		.join(' ');
}

/**
 * The name a shelf gets unless you rename it. Filter shelves say "films" or
 * "shows" when they show only one (chosen in the Filters tab, 0.6.0).
 */
export function defaultTitle(s: ShelfSource, media: ShelfMedia = 'both'): string {
	switch (s.kind) {
		case 'top-picks':
			return 'Top picks for you';
		case 'services':
			return 'Streaming charts';
		case 'service':
			return `Charts on ${serviceName(s.service)}`;
		case 'trending':
			return 'Trending';
		case 'most-watched':
			return 'Most watched';
		case 'anticipated':
			return 'Most anticipated for you';
		case 'list':
		case 'public-list':
			return s.name;
		case 'filter':
			return filterTitle(s, media);
	}
}

/** One line under the shelf's name in the editor, saying where it comes from. */
export function sourceLabel(s: ShelfSource): string {
	switch (s.kind) {
		case 'top-picks':
			return 'From what you watch, the lists you like, and your favourite genres';
		case 'services':
			return 'Top 10 or most popular, with a switch for each service';
		case 'service':
			return `Top 10 or most popular on ${serviceName(s.service)}`;
		case 'trending':
			return "What everyone's watching right now";
		case 'most-watched':
			return 'The most-watched titles this week';
		case 'anticipated':
			return 'Unreleased films and new shows that suit you';
		case 'list':
			return `List by ${s.owner}`;
		case 'public-list':
			return `${LIST_SERVICE_NAMES[s.service]} list${s.owner ? ` by ${s.owner}` : ''}`;
		case 'filter':
			return 'Filters on TMDB';
	}
}

/** Two sources are the same shelf (used to mark built-ins already added). */
export function sameSource(a: ShelfSource, b: ShelfSource): boolean {
	if (a.kind !== b.kind) return false;
	if (a.kind === 'service' && b.kind === 'service') return a.service === b.service;
	if (a.kind === 'list' && b.kind === 'list') return a.id === b.id;
	if (a.kind === 'filter' && b.kind === 'filter') {
		return (
			a.genre === b.genre && a.decade === b.decade && a.service === b.service && a.sort === b.sort
		);
	}
	if (a.kind === 'public-list' && b.kind === 'public-list') {
		return a.service === b.service && a.id === b.id;
	}
	return true;
}

/** A new shelf with sensible options for its source. */
export function newShelf(source: ShelfSource, id: string, media: ShelfMedia = 'both'): ShelfConfig {
	const chart = source.kind === 'services' || source.kind === 'service';
	return {
		id,
		source,
		title: null,
		media,
		// A chart is a ranking: hiding titles would leave gaps in it.
		hideWatched: !chart,
		hideWatchlisted: false,
		limit: chart ? 10 : 30
	};
}

/**
 * What every account starts with: the shelves Discover had before it could be
 * changed. The ids match the old per-browser settings' row names.
 */
export function defaultLayout(): Layout {
	return {
		v: 1,
		shelves: [
			newShelf({ kind: 'top-picks' }, 'top-picks'),
			newShelf({ kind: 'services' }, 'top10'),
			newShelf({ kind: 'trending' }, 'trending'),
			newShelf({ kind: 'most-watched' }, 'mostWatched'),
			newShelf({ kind: 'anticipated' }, 'anticipated')
		]
	};
}

// ---------------------------------------------------------------------------
// Validation: a layout comes from the phone, so check every field.
// ---------------------------------------------------------------------------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => {
	if (typeof v !== 'string') return null;
	const t = v.trim().replace(/\s+/g, ' ');
	return t && t.length <= max ? t : null;
};

function parseSource(v: unknown): ShelfSource | null {
	if (!isObj(v)) return null;
	switch (v.kind) {
		case 'top-picks':
		case 'services':
		case 'trending':
		case 'most-watched':
		case 'anticipated':
			return { kind: v.kind };
		case 'service': {
			const s = SERVICES.find((x) => x.code === v.service);
			return s ? { kind: 'service', service: s.code } : null;
		}
		case 'list': {
			const name = text(v.name, 200);
			const owner = text(v.owner, 100) ?? '';
			return Number.isSafeInteger(v.id) && (v.id as number) > 0 && name
				? { kind: 'list', id: v.id as number, name, owner }
				: null;
		}
		case 'public-list': {
			const name = text(v.name, 200);
			const owner = text(v.owner, 100) ?? '';
			const service = v.service === 'trakt' || v.service === 'mdblist' ? v.service : null;
			return service && Number.isSafeInteger(v.id) && (v.id as number) > 0 && name
				? { kind: 'public-list', service, id: v.id as number, name, owner }
				: null;
		}
		case 'filter': {
			const genre = v.genre === null ? null : GENRES.find((g) => g.key === v.genre)?.key;
			const decade = v.decade === null ? null : DECADES.find((d) => d === v.decade);
			const service = v.service === null ? null : SERVICES.find((x) => x.code === v.service)?.code;
			const sort = SORTS.find((x) => x.key === v.sort)?.key;
			if (genre === undefined || decade === undefined || service === undefined || !sort) {
				return null;
			}
			return { kind: 'filter', genre, decade, service, sort };
		}
		default:
			return null;
	}
}

function parseShelf(v: unknown): ShelfConfig | null {
	if (!isObj(v)) return null;
	const source = parseSource(v.source);
	if (!source) return null;
	if (typeof v.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(v.id)) return null;
	// An empty name means "use the default name".
	let title: string | null = null;
	if (typeof v.title === 'string') {
		const t = v.title.trim().replace(/\s+/g, ' ');
		if (t.length > MAX_TITLE) return null;
		title = t || null;
	} else if (v.title !== null) return null;
	if (v.media !== 'both' && v.media !== 'movie' && v.media !== 'show') return null;
	if (typeof v.hideWatched !== 'boolean' || typeof v.hideWatchlisted !== 'boolean') return null;
	if (!LIMITS.includes(v.limit as ShelfLimit)) return null;
	return {
		id: v.id,
		source,
		title,
		media: v.media,
		hideWatched: v.hideWatched,
		hideWatchlisted: v.hideWatchlisted,
		limit: v.limit as ShelfLimit
	};
}

/** A checked layout, or a message saying what's wrong with it. */
export function parseLayout(v: unknown): Layout | string {
	if (!isObj(v) || !Array.isArray(v.shelves)) return 'Expected a list of shelves.';
	if (v.shelves.length > MAX_SHELVES) return `Discover can have up to ${MAX_SHELVES} shelves.`;
	const shelves: ShelfConfig[] = [];
	for (const raw of v.shelves) {
		const shelf = parseShelf(raw);
		if (!shelf) return 'One of the shelves is not valid.';
		if (shelves.some((s) => s.id === shelf.id)) return 'Two shelves have the same id.';
		shelves.push(shelf);
	}
	return { v: 1, shelves };
}
