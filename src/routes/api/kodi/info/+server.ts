/**
 * GET /api/kodi/info?device=…: summary and cast of what a Kodi box is playing.
 * With &guests=1, this episode's guest stars instead. Asked for on tap, never
 * by the 2 s poll.
 */
import { json } from '@sveltejs/kit';
import { ApiError } from '#lib/server/errors.ts';
import { KodiError, nowPlaying, readKodi } from '#lib/server/kodi.ts';
import { nowGuests, nowInfo } from '#lib/server/now-info.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, cookies }) => {
	const device = readKodi(cookies).devices.find((d) => d.id === url.searchParams.get('device'));
	if (!device) return json({ message: 'Unknown Kodi box.' }, { status: 400 });
	const headers = { 'Cache-Control': 'no-store' };
	try {
		const raw = await nowPlaying(device);
		if (!raw) return json({ message: `Nothing is playing on ${device.name}.` }, { status: 404 });
		if (url.searchParams.get('guests') === '1') {
			return json({ guests: await nowGuests(device, raw) }, { headers });
		}
		const info = await nowInfo(device, raw);
		if (!info) return json({ message: 'No details for this video.' }, { status: 404 });
		return json({ info }, { headers });
	} catch (err) {
		if (err instanceof KodiError || err instanceof ApiError) {
			return json({ message: err.message }, { status: 502 });
		}
		throw err;
	}
};
