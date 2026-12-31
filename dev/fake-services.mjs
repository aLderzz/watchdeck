/**
 * Pretend Trakt, MDBList and TMDB for testing Watchdeck without accounts or
 * the internet. No packages needed. Everything in it (titles, people, dates)
 * is made up, and dates move with today's date.
 *
 *   node dev/fake-services.mjs                       listens on port 8090
 *   node --import ./dev/fake-services.mjs build      runs Watchdeck against it
 *
 * The second form sends Watchdeck's calls to the three services here instead
 * (see `reroute` at the end); FAKE_SERVICES sets another address. Set
 * TMDB_READ_TOKEN and TRAKT_CLIENT_ID to any text. Sign in with any MDBList
 * key, or with Trakt: the code is approved on the second check.
 *
 * Test controls (plain GET requests):
 *   /test/down?service=tmdb|trakt|mdblist   /test/up?service=…   /test/up
 *   /test/fail-writes?on=1|0   refuse edits (HTTP 500)
 *   /test/lose-answers?on=1|0  save edits but drop the answer (a timeout)
 *   /test/daily-limit?on=1|0   MDBList's daily limit is used up; resets 5 seconds later
 *   /test/log                  every call so far     /test/clear-log
 *   /test/state                the pretend library   /test/reset
 */
import http from 'node:http';
import { pathToFileURL } from 'node:url';

const DAY = 86_400_000;
const day = (n) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);
const instant = (n) => `${day(n)}T20:00:00.000Z`;
const year = new Date().getUTCFullYear();

// --- Titles and people --------------------------------------------------------

const PEOPLE = {
	901: 'Mara Quill', 902: 'Tobias Renn', 903: 'Ines Okoro', 904: 'Callum Voss', 905: 'Hana Lind',
	906: 'Edda Marsh', 907: 'Jonah Pell', 908: 'Priya Vance', 909: 'Luca Brandt', 910: 'Wren Ashby',
	911: 'Otto Lindqvist', 912: 'Saoirse Kane'
};
/** Weekly seasons: each is [number of episodes, days from now that episode 1 aired]. */
const SHOWS = [
	{ id: 101, title: 'The Last Harbour', year: year - 1, genres: ['Drama', 'Mystery'], seasons: [[8, -400], [8, -22]], cast: { 901: 'Isla Fenn', 902: 'Keeper Dunn', 903: 'Dr Amara Cole', 904: 'Sergeant Pike', 906: 'Ruth Fenn', 907: 'Harbourmaster Lowe', 908: 'Nadia', 909: 'Father Crane' }, names: { '2:4': 'Low Water', '2:5': 'The Second Lamp' }, overview: 'When the last keeper of a remote lighthouse goes missing, his daughter comes home to run the light, and finds a logbook full of ships that never docked.' },
	{ id: 102, title: 'Glasshouse', year: year - 2, genres: ['Drama'], seasons: [[10, -61]], cast: { 901: 'Nell', 910: 'Dorothy' } },
	{ id: 103, title: 'Cold Signal', year: year - 3, genres: ['Crime'], seasons: [[8, -900], [8, -500], [8, 18]], cast: { 901: 'Officer Brandt', 911: 'Chief Aske' } },
	{ id: 104, title: 'Night Freight', year, genres: ['Drama'], seasons: [[6, -120]], cast: { 901: 'June', 907: 'Marcus' } },
	{ id: 106, title: 'Paper Tigers', year: year - 1, genres: ['Comedy'], seasons: [[8, -200]], cast: { 912: 'Bea' } },
	{ id: 108, title: 'Marrow Lane', year: year - 2, genres: ['Crime'], seasons: [[10, -300]], cast: { 909: 'DI Holt' } },
	{ id: 109, title: 'Small Hours', year: year - 1, genres: ['Comedy'], seasons: [[6, -90]], cast: { 910: 'Tess' } }
];
const FILMS = [
	{ id: 203, title: 'Copper Sky', year: year - 1, genres: ['Western'], released: -300, cast: { 901: 'Ada Marsh', 904: 'Cole' } },
	{ id: 205, title: 'The Long Tide', year: year - 5, genres: ['Drama'], released: -1900, cast: { 901: 'Wren' } },
	{ id: 201, title: 'The Salt Road', year: year - 1, genres: ['Adventure'], released: -250, cast: { 902: 'Amir' } },
	{ id: 202, title: 'Quiet Engines', year: year - 3, genres: ['Drama'], released: -1100, cast: { 903: 'Lena' } },
	{ id: 206, title: 'A Field in Winter', year: year - 2, genres: ['Drama'], released: -700, cast: { 908: 'Anna' } },
	{ id: 207, title: 'Lanterns Over Vale', year, genres: ['Fantasy'], released: 9, cast: { 912: 'The Weaver' } }
];
// Enough others to fill Discover's rows.
const A = ['Silver', 'Hollow', 'Northern', 'Borrowed', 'Paper', 'Second', 'Velvet', 'Distant', 'Broken', 'Golden'];
const B = ['Orchard', 'Meridian', 'Letters', 'Compass', 'Summer', 'Station'];
for (let i = 0; i < 60; i++) {
	const base = { title: `${A[i % 10]} ${B[Math.floor(i / 10)]}`, year: year - (i % 9), genres: [['Drama', 'Comedy', 'Crime'][i % 3]], filler: true };
	if (i % 2) SHOWS.push({ ...base, id: 300 + i, seasons: [[6, -200 - i * 30]], cast: { [901 + (i % 12)]: 'Guest' } });
	else FILMS.push({ ...base, id: 300 + i, released: -200 - i * 30, cast: { [901 + (i % 12)]: 'Lead' } });
}
const find = (type, id) => (type === 'movie' ? FILMS : SHOWS).find((t) => t.id === Number(id));
const typeOf = (t) => (t.seasons ? 'show' : 'movie');
const episodesOf = (s) =>
	s.seasons.flatMap(([count, from], i) =>
		Array.from({ length: count }, (_, n) => ({
			season: i + 1, number: n + 1, id: s.id * 10_000 + (i + 1) * 100 + n + 1, air: from + n * 7,
			title: s.names?.[`${i + 1}:${n + 1}`] ?? `Part ${n + 1}`, last: n + 1 === count
		}))
	);
const art = (kind, t) => `/${kind}-${t.id}-${encodeURIComponent(t.title ?? t.name).replaceAll('%20', '_')}.jpg`;
const code = (e) => `S${String(e.season).padStart(2, '0')}E${String(e.number).padStart(2, '0')}`;

// --- The pretend person's library (one per service, so tests can't mix them up) ----

function newLibrary() {
	const watched = new Map(); // "showId" → Set of "season:episode"
	const upTo = (id, season, ep) => {
		const list = episodesOf(find('show', id)).filter((e) => e.season < season || (e.season === season && e.number <= ep));
		watched.set(id, new Set(list.map((e) => `${e.season}:${e.number}`)));
	};
	upTo(101, 2, 3); upTo(102, 1, 9); upTo(103, 2, 8); upTo(108, 1, 4); upTo(109, 1, 2);
	return {
		watchlist: new Map([['movie:201', instant(-3)], ['movie:202', instant(-20)], ['movie:206', instant(-40)], ['movie:207', instant(-5)], ['show:106', instant(-9)]]),
		watched, films: new Map([[205, instant(-30)]]),
		lastWatched: new Map([[101, instant(-8)], [102, instant(-5)], [103, instant(-450)], [108, instant(-12)], [109, instant(-20)]]),
		dropped: new Set(), plays: [], changed: { watched: instant(-5), watchlist: instant(-3), dropped: null }
	};
}
const aired = (s) => episodesOf(s).filter((e) => e.air < 0);
const following = (lib) => [...lib.watched].filter(([id, set]) => set.size && !lib.dropped.has(id)).map(([id]) => find('show', id));
const upNext = (lib) =>
	following(lib).flatMap((s) => {
		const seen = lib.watched.get(s.id);
		const next = aired(s).find((e) => !seen.has(`${e.season}:${e.number}`));
		return next ? [{ show: s, next, done: seen.size, total: aired(s).length, at: lib.lastWatched.get(s.id) ?? instant(0) }] : [];
	});
function calendar(lib, start, end) {
	const ids = new Set([...following(lib).map((s) => s.id), ...[...lib.watchlist.keys()].filter((k) => k.startsWith('show')).map((k) => Number(k.slice(5)))]);
	const shows = [...ids].flatMap((id) => {
		const show = find('show', id);
		return episodesOf(show).filter((e) => day(e.air) >= start && day(e.air) <= end).map((e) => ({ show, e }));
	});
	const films = FILMS.filter((f) => lib.watchlist.has(`movie:${f.id}`) && day(f.released) >= start && day(f.released) <= end);
	return { shows, films };
}

// --- Answers --------------------------------------------------------------------

class Status extends Error { constructor(code, body = {}) { super(String(code)); this.code = code; this.body = body; } }

/** Trending order: a couple followed, a couple new. */
const chart = (type) =>
	type === 'movie' ? [203, 205, 201, ...FILMS.filter((f) => f.filler).map((f) => f.id)] : [104, 102, 106, ...SHOWS.filter((s) => s.filler).map((s) => s.id)];

function trakt(lib, method, path, q, body) {
	const media = (t) => ({
		title: t.title, year: t.year, ids: { trakt: t.id + 5000, tmdb: t.id }, genres: t.genres.map((g) => g.toLowerCase()), rating: 7.8, votes: 1200,
		...(t.seasons ? { first_aired: instant(t.seasons[0][1]), status: 'returning series', airs: { timezone: 'Europe/London' } } : { released: day(t.released) })
	});
	const row = (t, extra = {}) => ({ [typeOf(t)]: media(t), ...extra });
	const ep = (e) => ({ season: e.season, number: e.number, title: e.title, ids: { trakt: e.id }, first_aired: instant(e.air), episode_type: e.last ? 'season_finale' : e.number === 1 ? (e.season === 1 ? 'series_premiere' : 'season_premiere') : 'standard' });
	let m;
	if (path === '/users/settings') return { user: { username: 'pretend', vip: false, ids: { slug: 'pretend', trakt: 77, uuid: 'x' } } };
	if (path === '/sync/last_activities') return { movies: { watched_at: lib.changed.watched }, episodes: { watched_at: lib.changed.watched }, shows: { dropped_at: lib.changed.dropped }, watchlist: { updated_at: lib.changed.watchlist }, lists: { updated_at: null, liked_at: null } };
	if (method === 'POST' && (m = /^\/sync\/watchlist(\/remove)?$/.exec(path))) return editWatchlist(lib, !m[1], body.movies, body.shows, (x) => x.ids.tmdb);
	if (method === 'POST' && (m = /^\/sync\/history(\/remove)?$/.exec(path))) return editWatched(lib, !m[1], body);
	if (method !== 'GET') throw new Status(404);
	if ((m = /^\/sync\/watchlist\/(movies|shows)/.exec(path))) return [...lib.watchlist].filter(([k]) => `${k.split(':')[0]}s` === m[1]).map(([k, at]) => row(find(...k.split(':')), { listed_at: at }));
	if (path === '/sync/progress/up_next') return upNext(lib).map((u) => ({ show: media(u.show), progress: { aired: u.total, completed: u.done, last_watched_at: u.at, next_episode: ep(u.next) } }));
	if (path === '/sync/progress/watched') return following(lib).map((s) => ({ show: media(s), progress: { aired: aired(s).length, completed: lib.watched.get(s.id).size } }));
	if (path === '/sync/watched/movies') return [...lib.films].map(([id, at]) => row(find('movie', id), { last_watched_at: at }));
	if (path === '/sync/watched/shows') return following(lib).map((s) => row(s, { last_watched_at: lib.lastWatched.get(s.id) }));
	if (path === '/sync/history/movies') return [...lib.films].map(([id, at]) => row(find('movie', id), { id, watched_at: at, type: 'movie' }));
	if (path === '/sync/history/episodes') return following(lib).map((s) => { const e = aired(s)[lib.watched.get(s.id).size - 1]; return row(s, { id: e.id, watched_at: lib.lastWatched.get(s.id), type: 'episode', episode: ep(e) }); });
	if ((m = /^\/sync\/history\/movies\/(\d+)$/.exec(path))) return lib.plays.filter((p) => p.film === m[1] - 5000).map((p, i) => ({ id: i + 1, watched_at: p.at }));
	if ( path.startsWith('/users/hidden') || path.startsWith('/users/me')) return [];
	if ((m = /^\/calendars\/my\/(shows|streaming)\/([\d-]+)\/(\d+)$/.exec(path))) {
		const end = new Date(Date.parse(m[2]) + (Number(m[3]) - 1) * DAY).toISOString().slice(0, 10);
		const c = calendar(lib, m[2], end);
		return m[1] === 'shows' ? c.shows.map(({ show, e }) => ({ first_aired: instant(e.air), show: media(show), episode: ep(e) })) : c.films.map((f) => ({ released: day(f.released), movie: media(f) }));
	}
	if ((m = /^\/(movies|shows)\/(trending|anticipated|watched\/weekly)$/.exec(path))) { const type = m[1].slice(0, -1); return chart(type).slice(0, Number(q.get('limit') ?? 10)).map((id) => row(find(type, id))); }
	if ((m = /^\/search\/tmdb\/(\d+)$/.exec(path))) { const t = find(q.get('type'), m[1]); return t ? [row(t, { type: q.get('type') })] : []; }
	if ((m = /^\/shows\/(\d+)\/progress\/watched$/.exec(path))) { const id = m[1] - 5000; const seen = lib.watched.get(id) ?? new Set(); return { seasons: find('show', id).seasons.map((_, i) => ({ number: i + 1, episodes: episodesOf(find('show', id)).filter((e) => e.season === i + 1).map((e) => ({ number: e.number, completed: seen.has(`${e.season}:${e.number}`) })) })) }; }
	if (path.startsWith('/lists/')) return [];
	throw new Status(404);
}

function mdblist(lib, method, path, q, body) {
	const img = (p) => `https://image.tmdb.org/t/p/w500${p}`;
	const item = (t, extra = {}) => ({ mediatype: typeOf(t), id: t.id, ids: { tmdb: t.id }, title: t.title, release_year: t.year, release_date: day(t.released ?? t.seasons[0][1]), poster: img(art('poster', t)), genres: t.genres, ratings: [{ source: 'mdblist', value: 78, score: 78, votes: 900 }], ...extra });
	const showOf = (s) => ({ ids: { tmdb: s.id }, title: s.title, year: s.year, poster: img(art('poster', s)) });
	let m;
	if (path === '/user') return { user_id: 55, username: 'pretend', plan: 'free', limits: { lists: 4, lists_items: 1000 }, rate_limit: 1000, rate_limit_remaining: 900, rate_limit_reset: Math.floor(Date.now() / 1000) + 40_000 };
	if (path === '/sync/last_activities') return { watched_at: lib.changed.watched, watchlisted_at: lib.changed.watchlist, dropped_at: lib.changed.dropped };
	if (method === 'POST' && (m = /^\/watchlist\/items\/(add|remove)$/.exec(path))) return editWatchlist(lib, m[1] === 'add', body.movies, body.shows, (x) => x.tmdb ?? x.ids?.tmdb);
	if (method === 'POST' && (m = /^\/sync\/watched(\/remove)?$/.exec(path))) return editWatched(lib, !m[1], body);
	if (method === 'POST' && path === '/sync/state/episode/tmdb') return { items: body.ids.map((id) => ({ id, watched: lib.watched.get(Math.floor(id / 10_000))?.has(`${Math.floor((id % 10_000) / 100)}:${id % 100}`) ?? false })) };
	if (method !== 'GET') throw new Status(404);
	if (path === '/watchlist/items') return [...lib.watchlist].map(([k, at]) => item(find(...k.split(':')), { watchlist_at: at })).sort((a, b) => b.watchlist_at.localeCompare(a.watchlist_at));
	if (path === '/upnext') return { has_more: false, items: upNext(lib).map((u) => ({ show: showOf(u.show), next_episode: { season: u.next.season, episode: u.next.number, display_code: code(u.next), title: u.next.title, air_date: instant(u.next.air) }, progress: { watched_episode_count: u.done, total_episode_count: u.total }, is_newly_aired: u.next.air > -8, last_watched_at: u.at })) };
	if (path === '/upnext/upcoming/episodes') return { items: calendar(lib, day(0), day(90)).shows.map(({ show, e }) => ({ show: showOf(show), next_episode: { season: e.season, episode: e.number, display_code: code(e), title: e.title, air_date: instant(e.air) } })) };
	if (path === '/sync/watched') {
		const kind = q.get('mediatype');
		if (q.get('extended') === 'ids_only') return kind === 'movie' ? { movies: [...lib.films.keys()].map((tmdb) => ({ tmdb })) } : { shows: following(lib).map((s) => ({ tmdb: s.id, completed: false })) };
		if (kind === 'movie') return { movies: [...lib.films].map(([id, at]) => ({ last_watched_at: at, movie: { title: find('movie', id).title, ids: { tmdb: id }, poster: img(art('poster', find('movie', id))) } })) };
		if (kind === 'show') return { shows: following(lib).map((s) => ({ last_watched_at: lib.lastWatched.get(s.id), show: { title: s.title, ids: { tmdb: s.id } } })) };
		// Every episode, a show's all at one time: what a season marked watched in one go looks like.
		return { episodes: following(lib).flatMap((s) => aired(s).slice(0, lib.watched.get(s.id).size).reverse().map((e) => ({ last_watched_at: lib.lastWatched.get(s.id), episode: { season: e.season, number: e.number, name: e.title, show: { title: s.title, ids: { tmdb: s.id } } } }))) };
	}
	if (path === '/sync/dropped') return { shows: [...lib.dropped].map((id) => ({ show: { ids: { tmdb: id } } })) };
	if ((m = /^\/sync\/history\/movie\/tmdb\/(\d+)$/.exec(path))) return { plays: lib.plays.filter((p) => p.film === Number(m[1])).map((p, i) => ({ play_id: i + 1, watched_at: p.at })) };
	if (path.startsWith('/sync/history/')) return { plays: [] };
	if (path === '/calendar/events') {
		const c = calendar(lib, q.get('start'), q.get('end'));
		return { events: [
			...c.shows.map(({ show, e }) => ({ id: `e${e.id}`, type: 'episode', release_type: 'episode', start: day(e.air), title: show.title, episode_title: e.title, show_tmdb: show.id, season_number: e.season, episode_number: e.number, display_code: code(e), is_season_premiere: e.number === 1, is_season_finale: e.last, poster: img(art('poster', show)), is_watchlist: lib.watchlist.has(`show:${show.id}`) })),
			...c.films.map((f) => ({ id: `m${f.id}`, type: 'movie', release_type: 'digital', start: day(f.released), title: f.title, tmdb: f.id, poster: img(art('poster', f)), is_watchlist: true }))
		] };
	}
	if ((m = /^\/lists\/official\/[^/]+\/items$/.exec(path))) { const type = q.get('mediatype'); return chart(type).slice(0, Number(q.get('limit'))).map((id) => item(find(type, id))); }
	if ((m = /^\/justwatch\/streaming-charts\/(movie|show)$/.exec(path))) return { results: chart(m[1]).slice(2, 12).map((id, i) => ({ rank: i + 1, title: find(m[1], id).title, year: find(m[1], id).year, poster: img(art('poster', find(m[1], id))), ids: { tmdb: id }, score: 75 })) };
	if ((m = /^\/tmdb\/(movie|show)\/(\d+)$/.exec(path))) return { score: 78, ratings: [{ source: 'imdb', value: 7.9, votes: 12_000 }, { source: 'tomatoes', value: 91, votes: 80 }] };
	if (path === '/lists/liked') return { lists: [] };
	if (path.startsWith('/lists/')) return [];
	throw new Status(404);
}

function editWatchlist(lib, add, movies = [], shows = [], idOf) {
	for (const [type, list] of [['movie', movies], ['show', shows]]) for (const x of list) {
		if (add) lib.watchlist.set(`${type}:${idOf(x)}`, new Date().toISOString());
		else lib.watchlist.delete(`${type}:${idOf(x)}`);
	}
	lib.changed.watchlist = new Date().toISOString();
	return { added: { movies: movies.length, shows: shows.length } };
}
function editWatched(lib, add, body) {
	const at = new Date().toISOString();
	for (const m of body.movies ?? []) {
		if (add) { lib.films.set(m.ids.tmdb, at); lib.plays.push({ film: m.ids.tmdb, at: m.watched_at ?? at }); }
		else { lib.films.delete(m.ids.tmdb); lib.plays = lib.plays.filter((p) => p.film !== m.ids.tmdb); }
	}
	for (const s of body.shows ?? []) {
		const set = lib.watched.get(s.ids.tmdb) ?? new Set();
		for (const season of s.seasons ?? []) for (const e of season.episodes) {
			const key = `${season.number}:${e.number}`;
			if (add) { set.add(key); lib.plays.push({ show: s.ids.tmdb, key, at: e.watched_at ?? at }); }
			else { set.delete(key); lib.plays = lib.plays.filter((p) => p.show !== s.ids.tmdb || p.key !== key); }
		}
		lib.watched.set(s.ids.tmdb, set); lib.lastWatched.set(s.ids.tmdb, at);
	}
	lib.changed.watched = at;
	return { ok: true };
}

function tmdb(path, q) {
	const GENRES = [[18, 'Drama'], [35, 'Comedy'], [80, 'Crime'], [37, 'Western'], [12, 'Adventure'], [14, 'Fantasy'], [9648, 'Mystery']].map(([id, name]) => ({ id, name }));
	const brief = (t) => ({
		id: t.id, media_type: t.seasons ? 'tv' : 'movie', [t.seasons ? 'name' : 'title']: t.title, [t.seasons ? 'first_air_date' : 'release_date']: `${t.year}-03-01`,
		poster_path: art('poster', t), backdrop_path: art('scene', t), overview: t.overview ?? `A made-up story called ${t.title}.`,
		genre_ids: t.genres.map((n) => GENRES.find((g) => g.name === n)?.id), vote_average: 7.6, vote_count: t.filler ? 250 : 1000 - t.id, popularity: 500 - (t.id % 300)
	});
	const person = (id, character) => ({ id: Number(id), name: PEOPLE[id], character, profile_path: Number(id) === 909 ? null : art('person', { id, name: PEOPLE[id] }) });
	const episode = (e) => ({ id: e.id, season_number: e.season, episode_number: e.number, name: e.title, air_date: day(e.air), runtime: 51, overview: 'SPOILER: what happens in this episode.', still_path: `/still-${e.id}-x.jpg`, vote_average: 8, vote_count: 60 });
	let m;
	if (path === '/authentication') return { success: true, status_message: 'Success.' };
	if (path === '/configuration') return { images: { secure_base_url: 'https://image.tmdb.org/t/p/', poster_sizes: [], backdrop_sizes: [], profile_sizes: [] } };
	if (path.startsWith('/genre/')) return { genres: GENRES };
	if (path === '/watch/providers/regions') return { results: [{ iso_3166_1: 'GB', english_name: 'United Kingdom' }, { iso_3166_1: 'US', english_name: 'United States' }] };
	if ((m = /^\/search\/(multi|movie|tv)$/.exec(path))) {
		const text = q.get('query').toLowerCase();
		const pool = m[1] === 'movie' ? FILMS : m[1] === 'tv' ? SHOWS : [...SHOWS, ...FILMS];
		const people = m[1] === 'multi' ? Object.entries(PEOPLE).filter(([, n]) => n.toLowerCase().includes(text)).map(([id]) => ({ ...person(id), media_type: 'person', known_for_department: 'Acting' })) : [];
		const results = [...pool.filter((t) => t.title.toLowerCase().includes(text)).map(brief), ...people];
		return { results, total_results: results.length };
	}
	if ((m = /^\/discover\/(movie|tv)$/.exec(path))) { const list = (m[1] === 'movie' ? FILMS : SHOWS).filter((t) => t.filler).map(brief); return { results: list.slice((Number(q.get('page') ?? 1) - 1) * 20).slice(0, 20) }; }
	if ((m = /^\/person\/(\d+)$/.exec(path))) {
		if (!PEOPLE[m[1]]) throw new Status(404);
		const cast = [...SHOWS, ...FILMS].filter((t) => t.cast[m[1]] && !t.filler).map((t) => ({ ...brief(t), character: t.cast[m[1]], episode_count: 8 }));
		// The lead has a long career, for "All 23 films and shows".
		if (m[1] === '901') cast.push(...FILMS.filter((f) => f.filler).slice(0, 17).map((f, i) => ({ ...brief(f), character: `Role ${i + 1}` })));
		return { ...person(m[1]), known_for_department: 'Acting', birthday: '1990-05-04', place_of_birth: 'Leith, Scotland', biography: `${PEOPLE[m[1]]} is a made-up actor.`, combined_credits: { cast, crew: [] } };
	}
	if ((m = /^\/tv\/(\d+)\/season\/(\d+)\/episode\/(\d+)$/.exec(path))) {
		const e = episodesOf(find('show', m[1])).find((x) => x.season === Number(m[2]) && x.number === Number(m[3]));
		if (!e) throw new Status(404);
		return { ...episode(e), crew: [], guest_stars: m[1] === '101' && e.number === 4 ? [person(905, 'The Stranger'), person(905, 'The Double')] : [] };
	}
	if ((m = /^\/(movie|tv)\/(\d+)$/.exec(path))) {
		const t = find(m[1] === 'tv' ? 'show' : 'movie', m[2]);
		if (!t) throw new Status(404);
		const cast = Object.entries(t.cast).map(([id, c]) => person(id, c));
		const out = {
			...brief(t), tagline: '', genres: t.genres.map((name) => ({ name })), runtime: t.seasons ? undefined : 112, status: 'Returning Series', created_by: [{ id: 912, name: PEOPLE[912] }],
			credits: t.seasons ? undefined : { cast, crew: [] }, aggregate_credits: t.seasons ? { cast: cast.map(({ character, ...c }) => ({ ...c, roles: [{ character }] })) } : undefined,
			number_of_seasons: t.seasons?.length, seasons: t.seasons?.map(([n, from], i) => ({ season_number: i + 1, name: `Season ${i + 1}`, episode_count: n, air_date: day(from) })),
			recommendations: { results: [...SHOWS, ...FILMS].filter((x) => typeOf(x) === typeOf(t) && x.id !== t.id).slice(0, 12).map(brief) },
			'watch/providers': { results: { GB: { flatrate: [{ provider_id: 8, provider_name: 'Pretendflix', logo_path: null }] } } }, videos: { results: [] }, external_ids: { imdb_id: null }
		};
		for (const part of (q.get('append_to_response') ?? '').split(',')) { const n = /^season\/(\d+)$/.exec(part)?.[1]; if (n) out[part] = { episodes: episodesOf(t).filter((e) => e.season === Number(n)).map(episode) }; }
		return out;
	}
	throw new Status(404);
}

/** Drawn artwork: a dusk scene for titles, a simple portrait for people. */
function image(name) {
	const [, kind, id] = /^\/?(\w+)-(\d+)-/.exec(name) ?? [null, 'scene', '1'];
	const h = (Number(id) * 47) % 360;
	const wide = kind === 'scene' || kind === 'still';
	const [w, ht] = wide ? [780, 439] : [400, 600];
	const svg = kind === 'person'
		? `<rect width="400" height="600" fill="hsl(${h} 45% 62%)"/><ellipse cx="200" cy="620" rx="190" ry="210" fill="hsl(${(h + 150) % 360} 40% 30%)"/><rect x="165" y="330" width="70" height="110" fill="hsl(25 45% ${45 + (id % 4) * 8}%)"/><ellipse cx="200" cy="260" rx="92" ry="118" fill="hsl(25 50% ${52 + (id % 4) * 8}%)"/><path d="M104 250q0-140 96-140t96 140q-30-70-96-70t-96 70z" fill="hsl(${(h + 40) % 360} 35% 20%)"/>`
		: `<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="hsl(${h} 45% 35%)"/><stop offset="1" stop-color="hsl(${(h + 40) % 360} 70% 72%)"/></linearGradient></defs><rect width="${w}" height="${ht}" fill="url(#g)"/><circle cx="${w * 0.7}" cy="${ht * 0.35}" r="${w * 0.08}" fill="hsl(${(h + 60) % 360} 90% 85%)"/><path d="M0 ${ht * 0.7}L${w * 0.25} ${ht * 0.5}L${w * 0.5} ${ht * 0.72}L${w * 0.75} ${ht * 0.55}L${w} ${ht * 0.7}V${ht}H0z" fill="hsl(${h} 40% 20%)"/><path d="M${w * 0.33} ${ht * 0.62}l8-${ht * 0.3}h24l8 ${ht * 0.3}z" fill="hsl(${h} 20% 90%)"/>`;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}">${svg}</svg>`;
}

// --- The server --------------------------------------------------------------------

const SERVICES = { 'api.trakt.tv': 'trakt', 'auth.trakt.tv': 'trakt', 'api.mdblist.com': 'mdblist', 'api.themoviedb.org': 'tmdb' };

export function fakeServices() {
	const s = {};
	const reset = () => Object.assign(s, { trakt: newLibrary(), mdblist: newLibrary(), down: new Set(), failWrites: false, loseAnswers: false, limit: false, log: [], checks: 0, lastWrite: 0 });
	reset();
	const server = http.createServer(async (req, res) => {
		const url = new URL(req.url, 'http://x');
		const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(body)); };
		const q = url.searchParams;
		if (url.pathname.startsWith('/test/')) {
			const cmd = url.pathname.slice(6);
			if (cmd === 'down') s.down.add(q.get('service'));
			else if (cmd === 'up') q.get('service') ? s.down.delete(q.get('service')) : s.down.clear();
			else if (cmd === 'fail-writes') s.failWrites = q.get('on') !== '0';
			else if (cmd === 'lose-answers') s.loseAnswers = q.get('on') !== '0';
			else if (cmd === 'daily-limit') s.limit = q.get('on') !== '0';
			else if (cmd === 'reset') reset();
			else if (cmd === 'clear-log') s.log = [];
			else if (cmd === 'log') return send(200, s.log);
			else if (cmd !== 'state') return send(404, {});
			const lib = (l) => ({ watchlist: [...l.watchlist.keys()], films: [...l.films.keys()], plays: l.plays });
			return send(200, { down: [...s.down], failWrites: s.failWrites, trakt: lib(s.trakt), mdblist: lib(s.mdblist) });
		}
		const [, host, rest] = /^\/([^/]+)(\/.*)$/.exec(url.pathname) ?? [];
		if (host === 'image.tmdb.org') { res.writeHead(200, { 'Content-Type': 'image/svg+xml' }); return res.end(image(rest.split('/').pop())); }
		const service = SERVICES[host];
		if (!service) return send(404, {});
		let text = '';
		for await (const c of req) text += c;
		const body = text ? JSON.parse(text) : {};
		s.log.push({ service, method: req.method, path: rest, query: Object.fromEntries([...q].filter(([k]) => k !== 'apikey')), body });
		if (s.down.has(service)) return req.socket.destroy();
		const isWrite = req.method !== 'GET' && !rest.startsWith('/oauth') && !rest.startsWith('/sync/state');
		if (isWrite && s.failWrites) return send(500, {});
		// MDBList's daily limit, used up for the next few seconds only.
		if (service === 'mdblist' && s.limit) { res.setHeader('X-RateLimit-Reset', String(Math.floor(Date.now() / 1000) + 5)); return send(429, { error: 'Daily limit reached' }); }
		if (service === 'trakt' && isWrite) {
			// Trakt's real limit: one write a second.
			if (Date.now() - s.lastWrite < 1000) { res.setHeader('Retry-After', '1'); return send(429, {}); }
			s.lastWrite = Date.now();
		}
		try {
			if (host === 'auth.trakt.tv') {
				if (rest === '/oauth/device/code') { s.checks = 0; return send(200, { device_code: 'pretend-device', user_code: 'ABCD1234', verification_url: 'https://trakt.tv/activate', expires_in: 600, interval: 1 }); }
				if (rest === '/oauth/device/token' && ++s.checks < 2) return send(400, {});
				if (rest === '/oauth/revoke') return send(200, {});
				return send(200, { access_token: 'pretend-access', refresh_token: 'pretend-refresh', expires_in: 604_800, created_at: Math.floor(Date.now() / 1000) });
			}
			if (service === 'tmdb') return send(200, tmdb(rest.replace(/^\/3/, ''), q));
			const answer = service === 'trakt' ? trakt(s.trakt, req.method, rest, q, body) : mdblist(s.mdblist, req.method, rest, q, body);
			// Saved, but the answer never arrives: a retry mustn't record it twice.
			if (isWrite && s.loseAnswers) return req.socket.destroy();
			return send(200, answer);
		} catch (e) {
			if (e instanceof Status) return send(e.code, e.body);
			console.error(service, req.method, rest, e);
			send(500, {});
		}
	});
	return { server, state: s };
}

/** Loaded with --import: send this process's calls to the services here instead. */
function reroute(to = process.env.FAKE_SERVICES ?? 'http://127.0.0.1:8090') {
	const real = globalThis.fetch;
	globalThis.fetch = (input, init) => {
		const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
		if (!SERVICES[url.hostname]) return real(input, init);
		return real(`${to}/${url.hostname}${url.pathname}${url.search}`, init);
	};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const port = Number(process.env.PORT ?? 8090);
	fakeServices().server.listen(port, '127.0.0.1', () => console.log(`Pretend Trakt, MDBList and TMDB on http://127.0.0.1:${port}`));
} else if (process.execArgv.some((a) => a.includes('fake-services'))) reroute();
