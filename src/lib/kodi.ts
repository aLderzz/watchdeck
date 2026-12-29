/**
 * "Play on Kodi" (Phase 8), browser side: what can be played, and the call
 * that asks the server to start it on a Kodi box. The server talks to Kodi,
 * so the Kodi login never reaches the browser.
 */

export type PlayTarget =
	| { type: 'movie'; tmdbId: number }
	| { type: 'episode'; tmdbId: number; season: number; episode: number }
	/** A show's next unwatched episode, as POV works it out (its "smart play"). */
	| { type: 'show'; tmdbId: number };

/** The Kodi boxes this browser knows about, without their logins (for the Play buttons). */
export type KodiSummary = { devices: { id: string; name: string }[]; defaultId: string | null };

/** Ask the server to start this title on a Kodi box; resolves to the box's name. */
export async function playOnKodi(target: PlayTarget, deviceId?: string): Promise<string> {
	const res = await fetch('/api/kodi', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ target, deviceId })
	});
	const body = (await res.json().catch(() => ({}))) as { message?: string; device?: string };
	if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
	return body.device ?? 'Kodi';
}

export const episodeCode = (season: number, episode: number) =>
	`S${String(season).padStart(2, '0')}E${String(episode).padStart(2, '0')}`;

// ---------------------------------------------------------------------------
// Now playing (Phase 9)
// ---------------------------------------------------------------------------

/** A subtitle or audio track: a short label, plus optional small print (e.g. the stream's own name). */
export type Track = { index: number; label: string; detail?: string };

/** What a Kodi box is playing, trimmed to what the bar needs. */
export type NowPlaying = {
	type: 'movie' | 'episode' | 'other';
	title: string;
	/** Show name for episodes. */
	showTitle: string | null;
	season: number | null;
	episode: number | null;
	/** TMDB id of the film or show (from POV's item details), for links and artwork. */
	tmdbId: number | null;
	posterPath: string | null;
	/** Wide artwork, for the full Now playing screen. */
	backdropPath: string | null;
	/** There's a summary and cast to show (see `NowInfo`). */
	hasInfo: boolean;
	/** Seconds. */
	time: number;
	total: number;
	paused: boolean;
	subtitles: Track[];
	/** Index of the subtitle shown, or null when subtitles are off. */
	subtitle: number | null;
	audio: Track[];
	audioIndex: number | null;
};

/** Someone in what's playing. `id` is TMDB's; null when the name came from Kodi. */
export type NowInfoPerson = {
	id: number | null;
	name: string;
	character: string;
	profilePath: string | null;
};

/** Cast and summary for what's playing, loaded when the player opens (never part of the poll). */
export type NowInfo = {
	type: 'movie' | 'show';
	/** Null when TMDB couldn't answer and the cast is Kodi's own. */
	tmdbId: number | null;
	title: string;
	/** "Drama, 2 seasons, since 2025". */
	about: string;
	/** The film's or series' summary. Not the episode's: that could spoil it. */
	overview: string;
	cast: NowInfoPerson[];
};

export type NowPersonTitle = {
	type: 'movie' | 'show';
	id: number;
	title: string;
	/** "2024, Nell". */
	note: string;
	posterPath: string | null;
	/** You've watched it (or some of it). */
	seen: boolean;
};
export type NowPerson = { name: string; profilePath: string | null; titles: NowPersonTitle[] };

export type KodiCommand =
	| { command: 'toggle' | 'stop' | 'subtitle-search' | 'next-episode' }
	| { command: 'seek'; seconds: number }
	| { command: 'seek-to'; percentage: number }
	| { command: 'subtitle'; index: number | null }
	| { command: 'audio'; index: number }
	/** Shift subtitle timing by steps of 0.1 s: positive = later, negative = earlier. */
	| { command: 'subtitle-delay'; steps: number };

/** What's playing on a box (null if nothing), polled by the Now playing bar. */
export async function getNowPlaying(deviceId: string): Promise<NowPlaying | null> {
	const res = await fetch(`/api/kodi/now?device=${encodeURIComponent(deviceId)}`);
	const body = (await res.json().catch(() => ({}))) as {
		playing?: NowPlaying | null;
		message?: string;
	};
	if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
	return body.playing ?? null;
}

export async function sendKodi(deviceId: string, cmd: KodiCommand): Promise<string | null> {
	const res = await fetch('/api/kodi/control', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ deviceId, ...cmd })
	});
	const body = (await res.json().catch(() => ({}))) as { message?: string };
	if (!res.ok) throw new Error(body.message ?? `HTTP ${res.status}`);
	return body.message ?? null;
}

// ---------------------------------------------------------------------------
// Remote (Phase 10)
// ---------------------------------------------------------------------------

export const REMOTE_KEYS = [
	'up',
	'down',
	'left',
	'right',
	'select',
	'back',
	'home',
	'info',
	'context',
	'osd'
] as const;
export type RemoteKey = (typeof REMOTE_KEYS)[number];

/** Press a remote button, or type text into Kodi's on-screen keyboard. */
export async function sendRemote(
	deviceId: string,
	input: { key: RemoteKey } | { text: string }
): Promise<void> {
	const res = await fetch('/api/kodi/input', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({ deviceId, ...input })
	});
	if (!res.ok) {
		const body = (await res.json().catch(() => ({}))) as { message?: string };
		throw new Error(body.message ?? `HTTP ${res.status}`);
	}
}
