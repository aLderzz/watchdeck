/**
 * Cast and info for what's playing (cast and info while watching), in this
 * page's memory only. Loaded when Now playing opens, and dropped as soon as
 * another title plays or playback stops.
 */
import type { NowInfo, NowInfoPerson, NowPlaying } from '#lib/kodi.ts';
import { np } from '#lib/nowplaying.svelte.ts';

export const nowInfo = $state<{
	/** Which title this is about, or null when nothing is held. */
	key: string | null;
	info: NowInfo | null;
	guests: NowInfoPerson[];
	/** The episode `guests` belongs to. */
	guestsFor: string | null;
	error: string | null;
	loading: boolean;
}>({ key: null, info: null, guests: [], guestsFor: null, error: null, loading: false });

/** By name, not TMDB id: the id comes and goes with TMDB, the title on screen doesn't. */
export const titleKey = (p: NowPlaying) => `${np.deviceId}|${p.type}|${p.showTitle ?? p.title}`;
const episodeKey = (p: NowPlaying) => `${titleKey(p)}|${p.season}|${p.episode}`;

export function dropInfo() {
	Object.assign(nowInfo, {
		key: null,
		info: null,
		guests: [],
		guestsFor: null,
		error: null,
		loading: false
	});
}

async function ask<T>(guests: boolean): Promise<T> {
	const res = await fetch(
		`/api/kodi/info?device=${encodeURIComponent(np.deviceId ?? '')}${guests ? '&guests=1' : ''}`
	);
	const body = (await res.json().catch(() => ({}))) as T & { message?: string };
	if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
	return body;
}

/** Load the summary and cast, unless they're here, on their way, or just failed (see `retryInfo`). */
export async function loadInfo(): Promise<void> {
	const p = np.playing;
	if (!p?.hasInfo) return;
	const key = titleKey(p);
	// Kodi's own names stood in while TMDB was down, and the poll says it's back:
	// ask again, leaving the names on screen meanwhile.
	const upgrade =
		nowInfo.key === key && !nowInfo.loading && nowInfo.info?.tmdbId === null && !!p.tmdbId;
	if (nowInfo.key === key && !upgrade) return;
	if (!upgrade) dropInfo();
	nowInfo.key = key;
	nowInfo.loading = true;
	try {
		const { info } = await ask<{ info: NowInfo }>(false);
		if (nowInfo.key === key) nowInfo.info = info;
	} catch (err) {
		if (nowInfo.key === key && !upgrade) {
			nowInfo.error = err instanceof Error ? err.message : String(err);
		}
	} finally {
		if (nowInfo.key === key) nowInfo.loading = false;
	}
}

/** After a failure: ask again. */
export function retryInfo() {
	dropInfo();
	void loadInfo();
}

/** This episode's guest stars. Extra, so a failure just leaves them out. */
export async function loadGuests(): Promise<void> {
	const p = np.playing;
	if (!p?.hasInfo || p.type !== 'episode' || nowInfo.guestsFor === episodeKey(p)) return;
	const key = episodeKey(p);
	nowInfo.guests = [];
	nowInfo.guestsFor = key;
	try {
		const { guests } = await ask<{ guests: NowInfoPerson[] }>(true);
		if (nowInfo.guestsFor === key) nowInfo.guests = guests;
	} catch {
		if (nowInfo.guestsFor === key) nowInfo.guestsFor = null;
	}
}
