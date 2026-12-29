/** GET /api/kodi/now?device=…: what a Kodi box is playing (polled by the Now playing bar). */
import { json } from '@sveltejs/kit';
import type { NowPlaying } from '#lib/kodi.ts';
import { KodiError, nowPlaying, readKodi } from '#lib/server/kodi.ts';
import { dropHeld, heldTitle } from '#lib/server/now-info.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const settings = readKodi(cookies);
	const device = settings.devices.find((d) => d.id === url.searchParams.get('device'));
	if (!device) return json({ message: 'Unknown Kodi box.' }, { status: 400 });

	try {
		const raw = await nowPlaying(device);
		if (!raw) {
			dropHeld(device);
			return json({ playing: null });
		}
		const playing: NowPlaying = { ...raw, posterPath: null, backdropPath: null, hasInfo: false };
		try {
			// Artwork and the link come from TMDB, which also says whether the id is
			// really TMDB's. The cast isn't sent here: this runs every 2 s.
			const title = await heldTitle(device, raw);
			playing.tmdbId = title?.tmdbId ?? null;
			playing.posterPath = title?.posterPath ?? null;
			playing.backdropPath = title?.backdropPath ?? null;
			playing.hasInfo = title !== null;
		} catch {
			// TMDB is down: no links, but Kodi may have a cast list of its own.
			playing.tmdbId = null;
			playing.hasInfo = true;
		}
		return json({ playing });
	} catch (err) {
		if (err instanceof KodiError) return json({ message: err.message }, { status: 502 });
		throw err;
	}
};
