/**
 * The title a Kodi box is playing, for Now playing's artwork and for "Cast and
 * info" (cast and info while watching).
 *
 * Held in memory only, one title per box: the 2 s poll reads it instead of
 * asking TMDB each time. It's dropped when something else plays, when playback
 * stops, and after five minutes without a poll (the phone is locked, or
 * everyone has closed the app). Nothing is written to disk.
 */
import type { NowInfo, NowInfoPerson } from '#lib/kodi.ts';
import { ApiError } from './errors';
import { kodiCast, type KodiDevice, type RawNowPlaying } from './kodi';
import { fetchGuestStars, getTitleOnce } from './tmdb';

export type HeldTitle = Omit<NowInfo, 'cast'> & {
	posterPath: string | null;
	backdropPath: string | null;
	cast: NowInfoPerson[];
};

type Held = {
	/** The title Kodi named: "show:101:the last harbour". */
	key: string;
	/** Null: TMDB's title has another name, so Kodi's id isn't a TMDB id. */
	title: Promise<HeldTitle | null>;
	/** TMDB failed: when to try again. */
	retryAt: number;
	guests?: { key: string; people: Promise<NowInfoPerson[]> };
	idle?: ReturnType<typeof setTimeout>;
};

const held = new Map<string, Held>();
const IDLE_MS = 5 * 60_000;
/** The poll runs every 2 s; a TMDB that's down shouldn't be asked that often. */
const RETRY_MS = 30_000;

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Whether Kodi and TMDB name the same title: an add-on could send another kind of id. */
export const sameName = (a: string, b: string) => plain(a) === plain(b);

const boxOf = (device: KodiDevice) => `${device.host}:${device.port}`;

/** Forget what a box was playing. */
export function dropHeld(device: KodiDevice): void {
	clearTimeout(held.get(boxOf(device))?.idle);
	held.delete(boxOf(device));
}

async function fetchTitle(type: 'movie' | 'show', id: number, expected: string | null) {
	const t = await getTitleOnce(type, id).catch((err: unknown) => {
		// TMDB has no such title: not its id. (Any other error: TMDB is having trouble.)
		if (err instanceof ApiError && err.status === 404) return null;
		throw err;
	});
	if (!t) return null;
	if (expected && !sameName(t.title, expected)) return null;
	const seasons = t.seasons.length;
	return {
		type,
		tmdbId: id,
		title: t.title,
		about: (type === 'show'
			? [
					t.genres[0],
					seasons ? `${seasons} season${seasons === 1 ? '' : 's'}` : null,
					t.year ? `since ${t.year}` : null
				]
			: [t.genres[0], t.year]
		)
			.filter(Boolean)
			.join(', '),
		overview: t.overview,
		posterPath: t.posterPath,
		backdropPath: t.backdropPath,
		cast: t.cast.map((c) => ({
			id: c.id,
			name: c.name,
			character: c.character,
			profilePath: c.profilePath
		}))
	};
}

/** Start (or keep) holding what this box is playing. */
function hold(device: KodiDevice, raw: RawNowPlaying): Held | null {
	if (!raw.tmdbId || raw.type === 'other') {
		dropHeld(device);
		return null;
	}
	const type = raw.type === 'movie' ? 'movie' : 'show';
	const expected = raw.type === 'movie' ? raw.title : raw.showTitle;
	const key = `${type}:${raw.tmdbId}:${plain(expected ?? '')}`;
	const box = boxOf(device);
	let entry = held.get(box);
	if (entry?.key !== key || (entry.retryAt && entry.retryAt <= Date.now())) {
		dropHeld(device);
		const fresh: Held = { key, retryAt: 0, title: fetchTitle(type, raw.tmdbId, expected) };
		fresh.title.catch(() => (fresh.retryAt = Date.now() + RETRY_MS));
		held.set(box, (entry = fresh));
	}
	clearTimeout(entry.idle);
	entry.idle = setTimeout(() => dropHeld(device), IDLE_MS);
	entry.idle.unref();
	return entry;
}

/** The title on screen, or null without a usable TMDB id. Throws if TMDB can't answer. */
export function heldTitle(device: KodiDevice, raw: RawNowPlaying): Promise<HeldTitle | null> {
	return hold(device, raw)?.title ?? Promise.resolve(null);
}

/**
 * Summary and cast. With TMDB down, Kodi's own cast list stands in: names and
 * roles only, as POV gives Kodi no person ids (so they can't be opened).
 */
export async function nowInfo(device: KodiDevice, raw: RawNowPlaying): Promise<NowInfo | null> {
	try {
		const title = await heldTitle(device, raw);
		if (!title) return null;
		const { type, tmdbId, about, overview, cast } = title;
		return { type, tmdbId, title: title.title, about, overview, cast };
	} catch (err) {
		if (!(err instanceof ApiError)) throw err;
		const cast = await kodiCast(device).catch(() => []);
		if (!cast.length) throw err;
		return {
			type: raw.type === 'movie' ? 'movie' : 'show',
			tmdbId: null,
			title: raw.showTitle ?? raw.title,
			about: '',
			overview: '',
			cast: cast.map((c) => ({ id: null, ...c, profilePath: null }))
		};
	}
}

/** This episode's guest stars: one TMDB call per episode, asked for when Cast and info opens. */
export async function nowGuests(device: KodiDevice, raw: RawNowPlaying): Promise<NowInfoPerson[]> {
	const { season, episode } = raw;
	if (raw.type !== 'episode' || season === null || episode === null) return [];
	const entry = hold(device, raw);
	const title = await entry?.title.catch(() => null);
	if (!entry || !title) return [];
	const key = `${season}:${episode}`;
	if (entry.guests?.key !== key) {
		const people = fetchGuestStars(title.tmdbId!, season, episode);
		entry.guests = { key, people };
		// Failed: ask again next time Cast and info opens.
		people.catch(() => {
			if (entry.guests?.people === people) entry.guests = undefined;
		});
	}
	const regulars = new Set(title.cast.map((c) => c.id));
	return (await entry.guests.people).filter((g) => !regulars.has(g.id));
}
