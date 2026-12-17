/** POST /api/kodi/control { deviceId, command, … }: pause, stop, seek, subtitles, audio, next episode. */
import { json } from '@sveltejs/kit';
import { episodeCode, type KodiCommand } from '#lib/kodi.ts';
import { control, KodiError, nowPlaying, play, readKodi } from '#lib/server/kodi.ts';
import { getEpisodes, getTitle } from '#lib/server/tmdb.ts';
import type { RequestHandler } from './$types';

const int = (v: unknown, min: number, max: number): v is number =>
	Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function parse(b: Record<string, unknown>): KodiCommand | null {
	switch (b.command) {
		case 'toggle':
		case 'stop':
		case 'subtitle-search':
		case 'next-episode':
			return { command: b.command };
		case 'seek':
			return int(b.seconds, -3600, 3600) ? { command: 'seek', seconds: b.seconds } : null;
		case 'seek-to':
			return typeof b.percentage === 'number' && b.percentage >= 0 && b.percentage <= 100
				? { command: 'seek-to', percentage: b.percentage }
				: null;
		case 'subtitle':
			return b.index === null || int(b.index, 0, 999)
				? { command: 'subtitle', index: b.index }
				: null;
		case 'audio':
			return int(b.index, 0, 999) ? { command: 'audio', index: b.index } : null;
		case 'subtitle-delay':
			return int(b.steps, -50, 50) && b.steps !== 0
				? { command: 'subtitle-delay', steps: b.steps }
				: null;
		default:
			return null;
	}
}

export const POST: RequestHandler = async ({ request, cookies }) => {
	// JSON only, so a form on another site can't send commands.
	if (!request.headers.get('content-type')?.startsWith('application/json')) {
		return json({ message: 'Expected JSON.' }, { status: 415 });
	}
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const cmd = body ? parse(body) : null;
	if (!cmd) return json({ message: 'Unknown command.' }, { status: 400 });

	const settings = readKodi(cookies);
	const device = settings.devices.find((d) => d.id === body?.deviceId);
	if (!device) return json({ message: 'Unknown Kodi box.' }, { status: 400 });

	try {
		if (cmd.command !== 'next-episode') {
			await control(device, cmd);
			return json({ message: null });
		}

		// Next episode: work it out from TMDB, then play it through POV like the Play buttons.
		const now = await nowPlaying(device);
		if (
			!now ||
			now.type !== 'episode' ||
			!now.tmdbId ||
			now.season === null ||
			now.episode === null
		) {
			return json(
				{ message: 'Next episode only works while an episode is playing.' },
				{ status: 400 }
			);
		}
		const show = await getTitle('show', now.tmdbId);
		const byS = await getEpisodes(
			now.tmdbId,
			show.seasons.map((s) => s.number)
		);
		const today = new Date().toISOString().slice(0, 10);
		const aired = show.seasons
			.flatMap((s) => byS[s.number] ?? [])
			.filter((e) => e.airDate && e.airDate <= today);
		const i = aired.findIndex((e) => e.season === now.season && e.number === now.episode);
		const next = i >= 0 ? aired[i + 1] : undefined;
		if (!next) return json({ message: 'That was the latest episode.' }, { status: 400 });
		await play(
			device,
			{ type: 'episode', tmdbId: now.tmdbId, season: next.season, episode: next.number },
			settings.prefs
		);
		return json({ message: `${episodeCode(next.season, next.number)} sent to ${device.name}` });
	} catch (err) {
		if (err instanceof KodiError) return json({ message: err.message }, { status: 502 });
		throw err;
	}
};
