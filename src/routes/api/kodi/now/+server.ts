/** GET /api/kodi/now?device=…: what a Kodi box is playing (polled by the Now playing bar). */
import { json } from '@sveltejs/kit';
import type { NowPlaying } from '#lib/kodi.ts';
import { KodiError, nowPlaying, readKodi } from '#lib/server/kodi.ts';
import { getTitle } from '#lib/server/tmdb.ts';
import type { RequestHandler } from './$types';

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export const GET: RequestHandler = async ({ url, cookies }) => {
	const settings = readKodi(cookies);
	const device = settings.devices.find((d) => d.id === url.searchParams.get('device'));
	if (!device) return json({ message: 'Unknown Kodi box.' }, { status: 400 });

	try {
		const raw = await nowPlaying(device);
		if (!raw) return json({ playing: null });
		const playing: NowPlaying = { ...raw, posterPath: null, backdropPath: null };
		if (raw.tmdbId && raw.type !== 'other') {
			try {
				// Artwork and the link come from TMDB. If the id doesn't match the name Kodi
				// shows (an add-on could send another kind of id), leave them out.
				const title = await getTitle(raw.type === 'movie' ? 'movie' : 'show', raw.tmdbId);
				const expected = raw.type === 'movie' ? raw.title : raw.showTitle;
				if (!expected || plain(title.title) === plain(expected)) {
					playing.posterPath = title.posterPath;
					playing.backdropPath = title.backdropPath;
				} else {
					playing.tmdbId = null;
				}
			} catch {
				playing.tmdbId = null;
			}
		}
		return json({ playing });
	} catch (err) {
		if (err instanceof KodiError) return json({ message: err.message }, { status: 502 });
		throw err;
	}
};
