/** POST /api/kodi { target, deviceId? }: start a film or episode in POV on a Kodi box. */
import { json } from '@sveltejs/kit';
import type { PlayTarget } from '#lib/kodi.ts';
import { KodiError, play, readKodi } from '#lib/server/kodi.ts';
import type { RequestHandler } from './$types';

const posInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

function parseTarget(raw: unknown): PlayTarget | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const t = raw as Record<string, unknown>;
	if (t.type === 'movie' && posInt(t.tmdbId)) return { type: 'movie', tmdbId: t.tmdbId };
	if (t.type === 'show' && posInt(t.tmdbId)) return { type: 'show', tmdbId: t.tmdbId };
	if (
		t.type === 'episode' &&
		posInt(t.tmdbId) &&
		posInt(t.season) &&
		Number.isInteger(t.episode) &&
		(t.episode as number) >= 0
	) {
		return { type: 'episode', tmdbId: t.tmdbId, season: t.season, episode: t.episode as number };
	}
	return null;
}

export const POST: RequestHandler = async ({ request, cookies }) => {
	// JSON only, so a form on another site can't trigger playback.
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Expected JSON.' }, { status: 415 });
	}
	const body = (await request.json().catch(() => null)) as {
		target?: unknown;
		deviceId?: unknown;
	} | null;
	const target = parseTarget(body?.target);
	if (!target) return json({ message: 'Nothing to play.' }, { status: 400 });

	const settings = readKodi(cookies);
	const id = typeof body?.deviceId === 'string' ? body.deviceId : settings.defaultId;
	const device = settings.devices.find((d) => d.id === id);
	if (!device) return json({ message: 'Add a Kodi box in Settings first.' }, { status: 400 });

	try {
		await play(device, target, settings.prefs);
		return json({ device: device.name });
	} catch (err) {
		if (err instanceof KodiError) return json({ message: err.message }, { status: 502 });
		throw err;
	}
};
