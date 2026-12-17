/**
 * TMDB id → Trakt id (Trakt integration, session 3).
 *
 * Watchdeck knows titles by their TMDB id. Trakt's sync calls accept that
 * directly, but a few (a show's episode progress, a film's plays) need
 * Trakt's own id. One search finds it, along with Trakt's rating, which the
 * title page shows. Kept on disk for a week, shared by everyone.
 */
import type { MediaType } from '#lib/media.ts';
import { DAY } from '../../cache';
import { cachedOnDisk } from '../../disk-cache';
import { ApiError } from '../../errors';
import { SERVICE } from './auth';
import { get } from './client';
import type { TMovie, TShow } from './convert';

export type TraktTitle = { trakt: number; rating: number | null; votes: number | null };

export const LOOKUP_STORE = 'trakt-titles';
const LOOKUP_TTL = 7 * DAY;

export function lookup(type: MediaType, tmdbId: number): Promise<TraktTitle> {
	return cachedOnDisk(LOOKUP_STORE, `${type}:${tmdbId}`, LOOKUP_TTL, async () => {
		const { data } = await get<{ type: string; movie?: TMovie; show?: TShow }[]>(
			`/search/tmdb/${tmdbId}`,
			{ type, extended: 'full' }
		);
		const hit = data.map((r) => (type === 'movie' ? r.movie : r.show)).find(Boolean);
		if (!hit?.ids.trakt) {
			throw new ApiError(SERVICE, 'http', `This title isn't on Trakt yet.`, 404);
		}
		return { trakt: hit.ids.trakt, rating: hit.rating ?? null, votes: hit.votes ?? null };
	});
}
