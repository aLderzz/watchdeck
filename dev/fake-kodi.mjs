/**
 * A pretend Kodi box for testing Watchdeck without a Pi. No packages needed.
 *   node fake-kodi.mjs            listens on port 8080, login kodi / kodi
 * In Watchdeck: Settings > Kodi > add 127.0.0.1, port 8080, kodi / kodi.
 *
 * Test controls (plain GET requests, not part of Kodi):
 *   /test/play?tmdb=1396&season=1&episode=1&show=Breaking%20Bad&title=Pilot
 *   /test/play?tmdb=238&title=The%20Godfather        a film
 *   /test/play?title=Mystery                          playing, but no TMDB id
 * Add &cast=Mara%20Quill:Isla%20Fenn,Tobias%20Renn:Keeper%20Dunn for the cast POV sends.
 *   /test/stop   /test/down   /test/up   /test/state
 */
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export function fakeKodi({ user = 'kodi', pass = 'kodi', addon = '0.10.0' } = {}) {
	const s = { playing: null, startedAt: 0, base: 0, paused: false, down: false, queue: [], subtitle: null, audio: 0, log: [] };
	const auth = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
	const TOTAL = 3060;
	const now = () => Math.min(TOTAL, s.base + (s.paused || !s.playing ? 0 : (Date.now() - s.startedAt) / 1000));
	const jump = (t) => { s.base = Math.max(0, Math.min(TOTAL, t)); s.startedAt = Date.now(); };
	const clock = (t) => ({ hours: Math.floor(t / 3600), minutes: Math.floor((t % 3600) / 60), seconds: Math.floor(t % 60), milliseconds: 0 });
	const start = (p) => { s.playing = p; s.paused = false; s.subtitle = null; s.audio = 0; jump(0); };
	const fromPov = (url) => {
		const q = new URLSearchParams(url.split('?')[1]);
		const tmdb = q.get('tmdb_id');
		const ep = q.get('mediatype') === 'episode' || q.get('mode') === 'smart_play_media';
		start({ tmdb, title: `Title ${tmdb}`, show: ep ? `Show ${tmdb}` : null, season: ep ? Number(q.get('season') ?? 1) : -1, episode: ep ? Number(q.get('episode') ?? 1) : -1 });
	};
	const SUBS = [{ index: 0, language: 'eng', name: 'English' }, { index: 1, language: 'eng', name: 'English SDH', isimpaired: true }];
	const AUDIO = [{ index: 0, language: 'eng', name: '', codec: 'eac3', channels: 6 }, { index: 1, language: 'fre', name: '', codec: 'aac', channels: 2 }];
	class Refused extends Error {}
	const need = () => { if (!s.playing) throw new Refused(); };
	const calls = {
		'Application.GetProperties': () => ({ name: 'Kodi', version: { major: 21, minor: 3 } }),
		'Addons.GetAddonDetails': (p) => {
			if (p.addonid === 'plugin.video.pov') return { addon: { version: '6.12.10', enabled: true } };
			if (p.addonid === 'service.watchdeck' && addon) return { addon: { version: addon, enabled: true } };
			throw new Refused();
		},
		'JSONRPC.NotifyAll': (p) => { if (p.message === 'play') fromPov(p.data.url); return 'OK'; },
		'Playlist.Clear': () => { s.queue = []; return 'OK'; },
		'Playlist.Add': (p) => { s.queue.push(p.item); return 'OK'; },
		'Playlist.GetItems': () => ({ items: s.queue }),
		'Player.Open': () => { if (s.queue[0]) fromPov(s.queue[0].file); return 'OK'; },
		'Player.GetActivePlayers': () => (s.playing ? [{ playerid: 1, type: 'video' }] : []),
		'Player.GetItem': (a) => { need(); const p = s.playing; return { item: { ...(a.properties?.includes('cast') ? { cast: p.cast ?? [] } : {}), type: p.show ? 'episode' : 'movie', label: p.title, title: p.title, showtitle: p.show ?? '', season: p.season, episode: p.episode, file: 'http://example.invalid/stream.mkv', uniqueid: p.tmdb ? { tmdb: String(p.tmdb) } : {} } }; },
		'Player.GetProperties': () => { need(); return { time: clock(now()), totaltime: clock(TOTAL), speed: s.paused ? 0 : 1, subtitleenabled: s.subtitle !== null, currentsubtitle: s.subtitle === null ? null : SUBS[s.subtitle], subtitles: SUBS, audiostreams: AUDIO, currentaudiostream: AUDIO[s.audio] }; },
		'Player.PlayPause': () => { need(); const t = now(); s.paused = !s.paused; jump(t); return { speed: s.paused ? 0 : 1 }; },
		'Player.Stop': () => { need(); s.playing = null; return 'OK'; },
		'Player.Seek': (p) => { need(); jump(p.value.percentage !== undefined ? (TOTAL * p.value.percentage) / 100 : now() + p.value.seconds); return {}; },
		'Player.SetSubtitle': (p) => { need(); s.subtitle = p.subtitle === 'off' ? null : p.subtitle; return 'OK'; },
		'Player.SetAudioStream': (p) => { need(); s.audio = p.stream; return 'OK'; }
	};
	const server = http.createServer(async (req, res) => {
		const url = new URL(req.url, 'http://x');
		const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
		if (url.pathname.startsWith('/test/')) {
			const q = url.searchParams, cmd = url.pathname.slice(6);
			if (cmd === 'play') start({ tmdb: q.get('tmdb'), title: q.get('title') ?? 'Untitled', show: q.get('show'), season: Number(q.get('season') ?? -1), episode: Number(q.get('episode') ?? -1), cast: (q.get('cast') ?? '').split(',').filter(Boolean).map((c, order) => ({ name: c.split(':')[0], role: c.split(':')[1] ?? '', order })) });
			else if (cmd === 'stop') s.playing = null;
			else if (cmd === 'down' || cmd === 'up') s.down = cmd === 'down';
			else if (cmd !== 'state') return send(404, {});
			return send(200, { playing: s.playing, position: Math.floor(now()), paused: s.paused, down: s.down, queue: s.queue.length, calls: s.log.length, last: s.log.slice(-10) });
		}
		if (s.down) return req.socket.destroy();
		if (req.headers.authorization !== auth) return send(401, {});
		let text = '';
		for await (const c of req) text += c;
		let m;
		try { m = JSON.parse(text); } catch { return send(400, {}); }
		s.log.push(m.method);
		if (s.log.length > 5000) s.log.splice(0, 1000);
		const fn = calls[m.method] ?? (/^(Input|GUI)\./.test(m.method) ? () => 'OK' : null);
		if (!fn) return send(200, { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found.' } });
		try { send(200, { jsonrpc: '2.0', id: m.id, result: fn(m.params ?? {}) }); }
		catch (e) { if (!(e instanceof Refused)) console.error(e); send(200, { jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'Invalid params.' } }); }
	});
	return { server, state: s };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const port = Number(process.env.PORT ?? 8080);
	fakeKodi().server.listen(port, '127.0.0.1', () => console.log(`Pretend Kodi on http://127.0.0.1:${port} (kodi / kodi)`));
}
