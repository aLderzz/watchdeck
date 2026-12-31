/**
 * Kodi remote control (Phase 8): start a film or episode in the POV add-on
 * on a Kodi box, over Kodi's JSON-RPC web interface.
 *
 * Kodi side: Settings › Services › Control › "Allow remote control via HTTP",
 * with a username and password (port 8080 by default).
 *
 * POV plays by TMDB id (from POV 6.12.10's own menus):
 *   plugin://plugin.video.pov/?mode=play_media&mediatype=movie&tmdb_id=238
 *   plugin://plugin.video.pov/?mode=play_media&mediatype=episode&tmdb_id=1396&season=1&episode=1
 * plus optional autoplay=true|false (first good source vs POV's source list), and
 *   plugin://plugin.video.pov/?mode=smart_play_media&tmdb_id=1396
 * for a show's next unwatched episode, as POV works it out.
 * POV then scrapes the debrid service and plays as usual.
 *
 * Each browser's Kodi boxes (with their logins) are kept in an encrypted
 * httpOnly cookie, like the MDBList sign-in. Watchdeck has to be on the same
 * network as Kodi to reach it.
 */
import { randomBytes } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import type {
	KodiCommand,
	KodiSummary,
	NowPlaying,
	PlayTarget,
	RemoteKey,
	Track
} from '#lib/kodi.ts';
import * as env from '$app/env/private';
import { seal, unseal } from './session';

export const POV_ID = 'plugin.video.pov';
const COOKIE = 'watchdeck_kodi';
const MAX_DEVICES = 5;
const TIMEOUT_MS = 5_000;

export type KodiDevice = {
	id: string;
	name: string;
	host: string;
	port: number;
	username: string;
	password: string;
};

export type KodiPrefs = {
	/** 'pov': POV's own autoplay setting; 'auto': first good source; 'list': always show sources. */
	sources: 'pov' | 'auto' | 'list';
	// An "Alternative" start method (Addons.ExecuteAddon) was removed before going public:
	// POV restarted playback about 27 s after Stop. Cookies saved earlier may still carry
	// a `method` field; nothing reads it any more.
};

export type KodiSettings = {
	v: 1;
	devices: KodiDevice[];
	defaultId: string | null;
	prefs: KodiPrefs;
};

const EMPTY: KodiSettings = {
	v: 1,
	devices: [],
	defaultId: null,
	prefs: { sources: 'pov' }
};

// ---------------------------------------------------------------------------
// Settings cookie
// ---------------------------------------------------------------------------

/** Id of the Kodi box Watchdeck runs on, when it runs as a Kodi add-on. */
export const LOCAL_ID = 'local';

/**
 * The Kodi that Watchdeck runs beside (Phase 13, Kodi add-on), or null when
 * Watchdeck runs anywhere else. It is always 127.0.0.1, and the add-on passes
 * in Kodi's own web server port and login, so nobody has to type them.
 */
export function localDevice(): KodiDevice | null {
	const port = Number(env.KODI_LOCAL_PORT);
	if (!Number.isInteger(port) || port <= 0) return null;
	return {
		id: LOCAL_ID,
		name: env.KODI_LOCAL_NAME ?? 'This box',
		host: '127.0.0.1',
		port,
		username: env.KODI_LOCAL_USERNAME ?? '',
		password: env.KODI_LOCAL_PASSWORD ?? ''
	};
}

export function readKodi(cookies: Cookies): KodiSettings {
	const saved = unseal<KodiSettings>(cookies.get(COOKIE));
	const settings = saved?.v === 1 ? saved : structuredClone(EMPTY);
	const local = localDevice();
	if (!local) return settings;
	if (!saved) {
		// First visit: this box is already set up and is the default.
		settings.devices = [local];
		settings.defaultId = LOCAL_ID;
	} else {
		// Saved earlier: keep its name, but take the address and login from
		// Kodi each time, so a changed Kodi password doesn't break it.
		settings.devices = settings.devices.map((d) =>
			d.id === LOCAL_ID ? { ...local, name: d.name } : d
		);
	}
	return settings;
}

export function writeKodi(cookies: Cookies, settings: KodiSettings): void {
	if (!settings.devices.some((d) => d.id === settings.defaultId)) {
		settings.defaultId = settings.devices[0]?.id ?? null;
	}
	cookies.set(COOKIE, seal(settings), {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: 365 * 24 * 60 * 60
	});
}

export function clearKodi(cookies: Cookies): void {
	cookies.delete(COOKIE, { path: '/' });
}

/** What the Play buttons need: names only, never logins. */
export function summarise(settings: KodiSettings): KodiSummary {
	return {
		devices: settings.devices.map(({ id, name }) => ({ id, name })),
		defaultId: settings.defaultId
	};
}

export const newDeviceId = () => randomBytes(6).toString('base64url');

export { MAX_DEVICES };

/** Hostname or IPv4 address only: no scheme, path or credentials. */
export const validHost = (host: string) =>
	/^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(host);

// ---------------------------------------------------------------------------
// JSON-RPC
// ---------------------------------------------------------------------------

/** A Kodi problem with a message that's safe and useful to show. */
export class KodiError extends Error {
	constructor(
		message: string,
		public readonly code?: number
	) {
		super(message);
		this.name = 'KodiError';
	}
}

/** Kodi took the request but didn't answer within TIMEOUT_MS. */
class KodiTimeout extends KodiError {}

async function rpc<T>(device: KodiDevice, method: string, params?: object): Promise<T> {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (device.username || device.password) {
		const login = Buffer.from(`${device.username}:${device.password}`).toString('base64');
		headers.Authorization = `Basic ${login}`;
	}
	let res: Response;
	try {
		res = await fetch(`http://${device.host}:${device.port}/jsonrpc`, {
			method: 'POST',
			headers,
			body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params ?? {} }),
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch (err) {
		const message = `Couldn't reach ${device.name} at ${device.host}:${device.port}. Is it on, and is “Allow remote control via HTTP” turned on in Kodi?`;
		if (err instanceof Error && err.name === 'TimeoutError') throw new KodiTimeout(message);
		throw new KodiError(
			`Couldn't reach ${device.name} at ${device.host}:${device.port}. Is it on, and is “Allow remote control via HTTP” turned on in Kodi?`
		);
	}
	if (res.status === 401) throw new KodiError(`${device.name} rejected the username or password.`);
	if (!res.ok) throw new KodiError(`${device.name} answered HTTP ${res.status}.`);
	const body = (await res.json().catch(() => null)) as {
		result?: T;
		error?: { code: number; message: string };
	} | null;
	if (!body) throw new KodiError(`${device.name} sent an answer that isn't Kodi's.`);
	if (body.error) throw new KodiError(`Kodi: ${body.error.message}`, body.error.code);
	return body.result as T;
}

export type KodiCheck = { kodi: string; pov: string | null; povEnabled: boolean };

/** Connect, read Kodi's version, and check POV is installed. */
export async function testDevice(device: KodiDevice): Promise<KodiCheck> {
	const app = await rpc<{ name: string; version: { major: number; minor: number } }>(
		device,
		'Application.GetProperties',
		{ properties: ['name', 'version'] }
	);
	const kodi = `${app.name} ${app.version.major}.${app.version.minor}`;
	try {
		const { addon } = await rpc<{ addon: { version: string; enabled: boolean } }>(
			device,
			'Addons.GetAddonDetails',
			{ addonid: POV_ID, properties: ['version', 'enabled'] }
		);
		return { kodi, pov: addon.version, povEnabled: addon.enabled };
	} catch (err) {
		// Kodi answers "Invalid params" for an add-on that isn't installed.
		if (err instanceof KodiError && err.code === -32602) {
			return { kodi, pov: null, povEnabled: false };
		}
		throw err;
	}
}

/** The POV query string for a film or episode. */
export function povQuery(target: PlayTarget, sources: KodiPrefs['sources']): string {
	// Shows: POV's smart play picks the next unwatched episode from its own (MDBList-synced) history.
	if (target.type === 'show') {
		return `?${new URLSearchParams({ mode: 'smart_play_media', tmdb_id: String(target.tmdbId) }).toString()}`;
	}
	const params: Record<string, string> =
		target.type === 'movie'
			? { mode: 'play_media', mediatype: 'movie', tmdb_id: String(target.tmdbId) }
			: {
					mode: 'play_media',
					mediatype: 'episode',
					tmdb_id: String(target.tmdbId),
					season: String(target.season),
					episode: String(target.episode)
				};
	if (sources !== 'pov') params.autoplay = sources === 'auto' ? 'true' : 'false';
	return `?${new URLSearchParams(params).toString()}`;
}

/** Start playback. Kodi answers straight away; POV then finds a source on the TV. */
export async function play(device: KodiDevice, target: PlayTarget, prefs: KodiPrefs) {
	const file = `plugin://${POV_ID}/${povQuery(target, prefs.sources)}`;
	if (await hasPlayHelper(device)) {
		// Also clears an item an older Watchdeck left queued, which Kodi would replay.
		await rpc(device, 'Playlist.Clear', { playlistid: VIDEO });
		await rpc(device, 'JSONRPC.NotifyAll', {
			sender: HELPER_ID,
			message: 'play',
			data: { url: file }
		});
		return;
	}
	await playFromQueue(device, file);
}

/**
 * The Watchdeck add-on's service (0.9.4) starts POV with RunPlugin when asked, as
 * POV's own menus do; see play_pov in kodi-addon/service.py for why that's better
 * than anything JSON-RPC offers. Any box with it installed and on gets that way,
 * whichever Watchdeck sends the Play; other boxes use playFromQueue.
 */
const HELPER_ID = 'service.watchdeck';
const HELPER_SINCE = [0, 9, 4];
const helperCache = new Map<string, { has: boolean; until: number }>();

async function hasPlayHelper(device: KodiDevice): Promise<boolean> {
	const key = `${device.host}:${device.port}`;
	const hit = helperCache.get(key);
	if (hit && hit.until > Date.now()) return hit.has;
	let has = false;
	try {
		const { addon } = await rpc<{ addon: { version: string; enabled: boolean } }>(
			device,
			'Addons.GetAddonDetails',
			{ addonid: HELPER_ID, properties: ['version', 'enabled'] }
		);
		const v = addon.version.split('.').map(Number);
		const newer = HELPER_SINCE.findIndex((n, i) => (v[i] ?? 0) !== n);
		has = addon.enabled && (newer === -1 || (v[newer] ?? 0) > HELPER_SINCE[newer]);
	} catch (err) {
		// Kodi answers "Invalid params" for an add-on that isn't installed.
		if (!(err instanceof KodiError && err.code === -32602)) throw err;
	}
	// Ten minutes, so an add-on update is picked up soon without asking on every Play.
	helperCache.set(key, { has, until: Date.now() + 10 * 60_000 });
	return has;
}

/**
 * Start POV from Kodi's video queue (playlist 1), for boxes without the add-on.
 * Opened as a bare file, Kodi files a plugin:// item under its music player, and then
 * reports no subtitles over JSON-RPC and won't switch them. The queue has its own
 * problems with POV (replays; see emptyQueueOncePlaying), which this works around.
 */
async function playFromQueue(device: KodiDevice, file: string) {
	// What's on now (for Next episode), so the watcher below can tell the new video apart.
	const before = await playingFile(device).catch(() => null);
	await rpc(device, 'Playlist.Clear', { playlistid: VIDEO });
	await rpc(device, 'Playlist.Add', { playlistid: VIDEO, item: { file } });
	// Watch from before Player.Open, because Kodi may not answer it (see below).
	const watch = emptyQueueOncePlaying(device, before);
	try {
		await rpc(device, 'Player.Open', { item: { playlistid: VIDEO, position: 0 } });
	} catch (err) {
		// Kodi answers Player.Open only once the queued item has started, and POV never
		// starts it: Kodi waits on POV for the whole episode. So no answer here is
		// normal; the calls above show the box is reachable. (Fix in 0.9.4: before,
		// this timeout threw, so the 0.8.1 queue fix never ran.)
		if (err instanceof KodiTimeout) return;
		watch.cancelled = true;
		throw err;
	}
}

const VIDEO = 1;

/** The file the video player is on, or null when no video (or no file yet) is playing. */
async function playingFile(device: KodiDevice): Promise<string | null> {
	const playerid = await videoPlayer(device);
	if (playerid === null) return null;
	const { item } = await rpc<{ item: { file?: string } }>(device, 'Player.GetItem', {
		playerid,
		properties: ['file']
	});
	return item.file || null;
}

/** One watcher per Kodi box: a newer Play replaces the older watcher. */
const watchers = new Map<string, { cancelled: boolean }>();
const WATCH_EVERY_MS = 2_000;
// Long enough for POV to scrape and for someone to pick from its source list.
const WATCH_FOR_MS = 5 * 60_000;

/**
 * Empty Kodi's video queue once POV's video has started (fix after 0.8.0).
 *
 * Why: POV doesn't hand its stream back to the queued plugin:// item. It starts the
 * stream itself with its own Player().play(url), so the queued item stays in the
 * queue, never "played". When the episode ends, Kodi moves on through the queue and
 * lands on that item again, so POV starts the same episode over; stopping that
 * leaves Kodi's "one or more items failed to play" playlist notice.
 * Once the real video is running, the queue has done its job (starting in the video
 * player, for subtitles), so clearing it leaves nothing to replay. Clearing the queue
 * doesn't stop the video, because POV's stream isn't in it.
 *
 * Runs in the background, so the Play button still answers straight away.
 */
function emptyQueueOncePlaying(device: KodiDevice, before: string | null): { cancelled: boolean } {
	const previous = watchers.get(device.id);
	if (previous) previous.cancelled = true;
	const watch = { cancelled: false };
	watchers.set(device.id, watch);
	const started = Date.now();
	const plugin = `plugin://${POV_ID}/`;
	const finish = () => {
		if (watchers.get(device.id) === watch) watchers.delete(device.id);
	};

	const check = async () => {
		if (watch.cancelled) return;
		try {
			const file = await playingFile(device);
			// A new video: not the one that was on before (Next episode), and not the
			// plugin item itself, which is what Kodi shows while POV is still working.
			if (file && file !== before && !file.startsWith(plugin)) {
				// Only if the queue still holds just Watchdeck's item, so a queue
				// someone built on the TV in the meantime is left alone.
				const { items } = await rpc<{ items?: { file?: string }[] }>(device, 'Playlist.GetItems', {
					playlistid: VIDEO,
					properties: ['file']
				});
				if (items?.length === 1 && items[0].file?.startsWith(plugin)) {
					await rpc(device, 'Playlist.Clear', { playlistid: VIDEO });
					console.log(`Kodi (${device.name}): video started, emptied the queue so it won't replay`);
				} else {
					console.log(
						`Kodi (${device.name}): video started, queue left alone (${items?.length ?? 0} items)`
					);
				}
				finish();
				return;
			}
		} catch {
			// The box went quiet for a moment; try again on the next tick.
		}
		if (Date.now() - started < WATCH_FOR_MS) setTimeout(() => void check(), WATCH_EVERY_MS);
		else {
			console.log(`Kodi (${device.name}): no new video within 5 minutes; queue left as it is`);
			finish();
		}
	};
	setTimeout(() => void check(), WATCH_EVERY_MS);
	return watch;
}

// ---------------------------------------------------------------------------
// Now playing and remote control (Phase 9)
// ---------------------------------------------------------------------------

type KodiTime = { hours: number; minutes: number; seconds: number };
const seconds = (t?: KodiTime) => (t ? t.hours * 3600 + t.minutes * 60 + t.seconds : 0);

type RawSubtitle = {
	index: number;
	language?: string;
	name?: string;
	isforced?: boolean;
	isimpaired?: boolean;
};
type RawAudio = {
	index: number;
	language?: string;
	name?: string;
	codec?: string;
	channels?: number;
	isimpaired?: boolean;
};

const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });

/** "eng" → "English"; Kodi uses ISO 639-2 codes, which Intl mostly knows. */
function languageName(code?: string): string {
	if (!code) return '';
	try {
		const name = languageNames.of(code);
		return name && name !== code ? name : code.toUpperCase();
	} catch {
		return code.toUpperCase();
	}
}

function channelsLabel(n?: number): string {
	if (!n) return '';
	return n === 2 ? 'Stereo' : n === 1 ? 'Mono' : `${n - 1}.1`;
}

function subtitleLabel(s: RawSubtitle): string {
	const base = languageName(s.language) || s.name || `Track ${s.index + 1}`;
	// "English SDH" next to "English": keep just the extra part.
	const name = s.name ?? '';
	const at = name.toLowerCase().indexOf(base.toLowerCase());
	const rest = (at >= 0 ? name.slice(0, at) + name.slice(at + base.length) : name).replace(
		/^[\s:()–-]+|[\s:()–-]+$/g,
		''
	);
	const extras = [
		rest && !/^(sub|subs|subtitles?|track)\s*\d*$/i.test(rest) ? rest : '',
		s.isforced ? 'Forced' : '',
		s.isimpaired ? 'SDH' : ''
	].filter(Boolean);
	const unique = [...new Set(extras.map((e) => e.toUpperCase()))].map(
		(u) => extras.find((e) => e.toUpperCase() === u) as string
	);
	return unique.length ? `${base} (${unique.join(', ')})` : base;
}

/** "English · 5.1", with the stream's own name (or else the codec) as small print. */
function audioTrack(a: RawAudio): Track {
	const base = languageName(a.language) || `Track ${a.index + 1}`;
	const label = [base, channelsLabel(a.channels), a.isimpaired ? 'Described' : '']
		.filter(Boolean)
		.join(' · ');
	const name = a.name && !/^(audio|track)\s*\d*$/i.test(a.name) ? a.name : '';
	return { index: a.index, label, detail: name || a.codec?.toUpperCase() || undefined };
}

/** The id of the video player, or null when nothing (or only music) is playing. */
async function videoPlayer(device: KodiDevice): Promise<number | null> {
	const players = await rpc<{ playerid: number; type: string }[]>(
		device,
		'Player.GetActivePlayers'
	);
	return players.find((p) => p.type === 'video')?.playerid ?? null;
}

export type RawNowPlaying = Omit<NowPlaying, 'posterPath' | 'backdropPath' | 'hasInfo'>;

export async function nowPlaying(device: KodiDevice): Promise<RawNowPlaying | null> {
	const playerid = await videoPlayer(device);
	if (playerid === null) return null;
	const [{ item }, props] = await Promise.all([
		rpc<{
			item: {
				type?: string;
				label?: string;
				title?: string;
				showtitle?: string;
				season?: number;
				episode?: number;
				uniqueid?: Record<string, string>;
			};
		}>(device, 'Player.GetItem', {
			playerid,
			properties: ['title', 'showtitle', 'season', 'episode', 'uniqueid']
		}),
		rpc<{
			time: KodiTime;
			totaltime: KodiTime;
			speed: number;
			subtitleenabled: boolean;
			currentsubtitle: RawSubtitle | null;
			subtitles: RawSubtitle[];
			audiostreams: RawAudio[];
			currentaudiostream: RawAudio | null;
		}>(device, 'Player.GetProperties', {
			playerid,
			properties: [
				'time',
				'totaltime',
				'speed',
				'subtitleenabled',
				'currentsubtitle',
				'subtitles',
				'audiostreams',
				'currentaudiostream'
			]
		})
	]);
	const tmdb = Number(item.uniqueid?.tmdb);
	const isEpisode =
		item.type === 'episode' || ((item.season ?? -1) >= 0 && (item.episode ?? -1) > 0);
	return {
		type: isEpisode ? 'episode' : item.type === 'movie' ? 'movie' : 'other',
		title: item.title || item.label || 'Playing',
		showTitle: isEpisode ? item.showtitle || null : null,
		season: isEpisode ? (item.season ?? null) : null,
		episode: isEpisode ? (item.episode ?? null) : null,
		tmdbId: Number.isInteger(tmdb) && tmdb > 0 ? tmdb : null,
		time: seconds(props.time),
		total: seconds(props.totaltime),
		paused: props.speed === 0,
		subtitles: (props.subtitles ?? []).map((s) => ({ index: s.index, label: subtitleLabel(s) })),
		subtitle: props.subtitleenabled && props.currentsubtitle ? props.currentsubtitle.index : null,
		audio: (props.audiostreams ?? []).map(audioTrack),
		audioIndex: props.currentaudiostream?.index ?? null
	};
}

/** The cast Kodi was given with the video: names and roles, no TMDB ids. */
export async function kodiCast(device: KodiDevice): Promise<{ name: string; character: string }[]> {
	const playerid = await videoPlayer(device);
	if (playerid === null) return [];
	const { item } = await rpc<{ item: { cast?: { name?: string; role?: string }[] } }>(
		device,
		'Player.GetItem',
		{ playerid, properties: ['cast'] }
	);
	return (item.cast ?? [])
		.flatMap((c) => (c.name ? [{ name: c.name, character: c.role ?? '' }] : []))
		.slice(0, 15);
}

/** Pause/resume, stop, seek, subtitles and audio on whatever video is playing. */
export async function control(
	device: KodiDevice,
	cmd: Exclude<KodiCommand, { command: 'next-episode' }>
) {
	if (cmd.command === 'subtitle-search') {
		await rpc(device, 'GUI.ActivateWindow', { window: 'subtitlesearch' });
		return;
	}
	const playerid = await videoPlayer(device);
	if (playerid === null) throw new KodiError(`Nothing is playing on ${device.name}.`);
	if (cmd.command === 'subtitle-delay') {
		// JSON-RPC has no subtitle-delay call; Kodi's own actions move it 0.1 s per press
		// (and flash its offset slider on the TV). Sent one at a time, in order.
		const action = cmd.steps > 0 ? 'subtitledelayplus' : 'subtitledelayminus';
		for (let i = 0; i < Math.abs(cmd.steps); i++) {
			await rpc(device, 'Input.ExecuteAction', { action });
		}
		return;
	}
	switch (cmd.command) {
		case 'toggle':
			await rpc(device, 'Player.PlayPause', { playerid, play: 'toggle' });
			break;
		case 'stop':
			await rpc(device, 'Player.Stop', { playerid });
			break;
		case 'seek':
			await rpc(device, 'Player.Seek', { playerid, value: { seconds: cmd.seconds } });
			break;
		case 'seek-to':
			await rpc(device, 'Player.Seek', { playerid, value: { percentage: cmd.percentage } });
			break;
		case 'subtitle':
			await rpc(
				device,
				'Player.SetSubtitle',
				cmd.index === null
					? { playerid, subtitle: 'off' }
					: { playerid, subtitle: cmd.index, enable: true }
			);
			break;
		case 'audio':
			await rpc(device, 'Player.SetAudioStream', { playerid, stream: cmd.index });
			break;
	}
}

// ---------------------------------------------------------------------------
// Remote (Phase 10)
// ---------------------------------------------------------------------------

const KEY_METHODS: Record<RemoteKey, string> = {
	up: 'Input.Up',
	down: 'Input.Down',
	left: 'Input.Left',
	right: 'Input.Right',
	select: 'Input.Select',
	back: 'Input.Back',
	home: 'Input.Home',
	info: 'Input.Info',
	context: 'Input.ContextMenu',
	osd: 'Input.ShowOSD'
};

export async function pressKey(device: KodiDevice, key: RemoteKey): Promise<void> {
	await rpc(device, KEY_METHODS[key]);
}

/** Type into Kodi's on-screen keyboard and confirm (done: true submits it). */
export async function sendText(device: KodiDevice, text: string): Promise<void> {
	await rpc(device, 'Input.SendText', { text, done: true });
}
