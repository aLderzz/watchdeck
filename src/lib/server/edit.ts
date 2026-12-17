/**
 * Apply an edit to your library (Phase 6) and drop the cached data it
 * affects, so the next page load shows the change. The tracking provider
 * makes the change (see providers/); this file checks the request first and
 * clears the caches after.
 */
import type { EditAction, EpisodeRef } from '#lib/edit.ts';
import { invalidate } from './cache';
import { prefix } from './library';
import { provider } from './providers';

const MAX_EPISODES = 2000;

const isId = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
const isType = (v: unknown) => v === 'movie' || v === 'show';
/** An edit request that doesn't make sense (answered with HTTP 400). */
export class BadEdit extends Error {}
const bad = (message: string) => new BadEdit(message);

/** Check untrusted JSON from the browser against the EditAction shapes. */
export function parseEdit(input: unknown): EditAction {
	const b = (input ?? {}) as Record<string, unknown>;
	switch (b.action) {
		case 'watchlist-add':
		case 'watchlist-remove':
			if (!isType(b.type) || !isId(b.tmdbId)) throw bad('Needs a type and tmdbId.');
			break;
		case 'movie-watched':
			if (!isId(b.tmdbId)) throw bad('Needs a tmdbId.');
			if (b.watchedAt !== undefined) {
				if (typeof b.watchedAt !== 'string' || Number.isNaN(Date.parse(b.watchedAt))) {
					throw bad('watchedAt must be a date.');
				}
				if (Date.parse(b.watchedAt) > Date.now() + 60_000) throw bad("Can't watch in the future.");
			}
			break;
		case 'movie-unwatched':
		case 'show-drop':
		case 'show-undrop':
			if (!isId(b.tmdbId)) throw bad('Needs a tmdbId.');
			break;
		case 'play-remove':
			if (!isType(b.type) || !isId(b.tmdbId) || !isId(b.playId)) throw bad('Needs a playId.');
			break;
		case 'episodes-watched':
		case 'episodes-unwatched': {
			const eps = b.episodes;
			const ok =
				isId(b.tmdbId) &&
				Array.isArray(eps) &&
				eps.length > 0 &&
				eps.length <= MAX_EPISODES &&
				eps.every(
					(e: unknown) =>
						isId((e as EpisodeRef)?.season) && Number.isInteger((e as EpisodeRef)?.number)
				);
			if (!ok) throw bad('Needs a tmdbId and a list of episodes.');
			break;
		}
		case 'list-like':
		case 'list-unlike':
			if (!isId(b.listId)) throw bad('Needs a listId.');
			break;
		default:
			throw bad('Unknown action.');
	}
	return b as EditAction;
}

/** What changes when you watch something. */
function watchedChanged(type: 'movie' | 'show', tmdbId: number) {
	const own = type === 'movie' ? `plays:movie:${tmdbId}` : `episodes-watched:${tmdbId}`;
	for (const key of ['watched-ids', 'history', 'upnext', own]) invalidate(`${prefix()}${key}`);
	// Some providers (MDBList) update Up Next and history in the background, so a
	// refetch right now can still be stale: drop those cached copies again once
	// it has caught up.
	const keyPrefix = prefix();
	for (const delay of provider().settleDelays) {
		setTimeout(() => {
			for (const key of ['history', 'upnext', own]) invalidate(`${keyPrefix}${key}`);
		}, delay);
	}
}

/** Which cached data an edit makes stale. */
function dropAffectedCaches(change: EditAction): void {
	const drop = (...keys: string[]) => {
		for (const key of keys) invalidate(`${prefix()}${key}`);
	};
	switch (change.action) {
		case 'watchlist-add':
		case 'watchlist-remove':
			// The watchlist also feeds upcoming episodes and the calendar.
			return drop('watchlist', 'upcoming', 'calendar');
		case 'movie-watched':
		case 'movie-unwatched':
			return watchedChanged('movie', change.tmdbId);
		case 'play-remove':
			return watchedChanged(change.type, change.tmdbId);
		case 'episodes-watched':
		case 'episodes-unwatched':
			return watchedChanged('show', change.tmdbId);
		case 'show-drop':
		case 'show-undrop':
			return drop('dropped', 'upnext');
		case 'list-like':
		case 'list-unlike':
			// Liked lists also feed Discover's top picks.
			return drop('liked', 'discover');
	}
}

export async function performEdit(change: EditAction): Promise<void> {
	await provider().edit(change);
	dropAffectedCaches(change);
}
