/**
 * Apply an edit to your MDBList library (Phase 6) and drop the cached data
 * it affects, so the next page load shows the change. Each edit is one
 * MDBList request; refreshing the affected data costs a request or two more.
 */
import type { EditAction, EpisodeRef } from '#lib/edit.ts';
import { invalidate } from './cache';
import { prefix } from './library';
import { get, send } from './mdblist';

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

/** Group episodes into MDBList's shows → seasons → episodes shape. */
function showBody(tmdbId: number, episodes: EpisodeRef[]) {
	const seasons = new Map<number, number[]>();
	for (const e of episodes) seasons.set(e.season, [...(seasons.get(e.season) ?? []), e.number]);
	return {
		shows: [
			{
				ids: { tmdb: tmdbId },
				seasons: [...seasons].map(([number, eps]) => ({
					number,
					episodes: eps.map((n) => ({ number: n }))
				}))
			}
		]
	};
}

type RawPlay = { play_id: number; watched_at: string; season_num?: number; episode_num?: number };

/**
 * Un-watch by deleting the plays too. MDBList's /sync/watched/remove only
 * clears the "watched" flag and leaves the plays in your history. Note MDBList
 * adds new plays to history in the background (~15–20 s after a mark), so a
 * very quick undo can leave one stray history entry; the watched flag is
 * still cleared. Reads the history fresh (not cached).
 */
async function removePlays(
	type: 'movie' | 'show',
	tmdbId: number,
	match: (p: RawPlay) => boolean
): Promise<void> {
	const { data } = await get<{ plays: RawPlay[] }>(`/sync/history/${type}/tmdb/${tmdbId}`);
	const ids = data.plays.filter(match).map((p) => p.play_id);
	if (ids.length) await send('POST', '/sync/watched/plays/remove', { play_ids: ids });
}

/** When to look again for a play MDBList hadn't added to history yet (ms after an undo). */
const STRAY_CHECKS = [30_000, 75_000, 150_000, 300_000];

/**
 * Remove plays of what you just un-watched as they land in history. Only
 * plays recorded before the undo are touched, so watching it again in the
 * meantime is safe. Best effort: runs in this server process.
 */
function removeStrayPlaysLater(
	type: 'movie' | 'show',
	tmdbId: number,
	match: (p: RawPlay) => boolean
) {
	const undoneAt = new Date().toISOString();
	for (const delay of STRAY_CHECKS) {
		setTimeout(() => {
			removePlays(type, tmdbId, (p) => match(p) && p.watched_at <= undoneAt).catch(() => {
				// Ignore: the next check (or the user) can try again.
			});
		}, delay);
	}
}

/** What changes when you watch something. */
function watchedChanged(type: 'movie' | 'show', tmdbId: number) {
	const own = type === 'movie' ? `plays:movie:${tmdbId}` : `episodes-watched:${tmdbId}`;
	for (const key of ['watched-ids', 'history', 'upnext', own]) invalidate(`${prefix()}${key}`);
	// MDBList updates Up Next and history in the background, so a refetch right
	// now can still be stale: drop those cached copies again once it has caught up.
	for (const delay of [45_000, 120_000]) {
		setTimeout(() => {
			for (const key of ['history', 'upnext', own]) invalidate(`${prefix()}${key}`);
		}, delay);
	}
}

export async function performEdit(change: EditAction): Promise<void> {
	switch (change.action) {
		case 'watchlist-add':
		case 'watchlist-remove': {
			const list = change.type === 'movie' ? 'movies' : 'shows';
			const verb = change.action === 'watchlist-add' ? 'add' : 'remove';
			await send('POST', `/watchlist/items/${verb}`, {
				[list]: [{ ids: { tmdb: change.tmdbId } }]
			});
			// The watchlist also feeds upcoming episodes and the calendar.
			for (const key of ['watchlist', 'upcoming', 'calendar']) invalidate(`${prefix()}${key}`);
			return;
		}
		case 'movie-watched':
			await send('POST', '/sync/watched', {
				movies: [
					{
						ids: { tmdb: change.tmdbId },
						watched_at: change.watchedAt ?? new Date().toISOString()
					}
				]
			});
			return watchedChanged('movie', change.tmdbId);
		case 'movie-unwatched':
			await removePlays('movie', change.tmdbId, () => true);
			removeStrayPlaysLater('movie', change.tmdbId, () => true);
			// Also clear the flag: a play saved moments ago may not be in history yet.
			await send('POST', '/sync/watched/remove', { movies: [{ ids: { tmdb: change.tmdbId } }] });
			return watchedChanged('movie', change.tmdbId);
		case 'play-remove':
			await send('POST', '/sync/watched/plays/remove', { play_ids: [change.playId] });
			return watchedChanged(change.type, change.tmdbId);
		case 'episodes-watched': {
			// One timestamp for the batch; MDBList records each episode as a play.
			const body = showBody(change.tmdbId, change.episodes);
			const now = new Date().toISOString();
			for (const season of body.shows[0].seasons) {
				for (const ep of season.episodes) Object.assign(ep, { watched_at: now });
			}
			await send('POST', '/sync/watched', body);
			return watchedChanged('show', change.tmdbId);
		}
		case 'episodes-unwatched': {
			const wanted = new Set(change.episodes.map((e) => `${e.season}:${e.number}`));
			const match = (p: RawPlay) => wanted.has(`${p.season_num}:${p.episode_num}`);
			await removePlays('show', change.tmdbId, match);
			removeStrayPlaysLater('show', change.tmdbId, match);
			// Also clear the flags: plays saved moments ago (or beyond the 200 in history) aren't visible.
			await send('POST', '/sync/watched/remove', showBody(change.tmdbId, change.episodes));
			return watchedChanged('show', change.tmdbId);
		}
		case 'show-drop':
		case 'show-undrop':
			await send('POST', change.action === 'show-drop' ? '/sync/dropped' : '/sync/dropped/remove', {
				shows: [{ ids: { tmdb: change.tmdbId } }]
			});
			for (const key of ['dropped', 'upnext']) invalidate(`${prefix()}${key}`);
			return;
		case 'list-like':
		case 'list-unlike':
			await send(change.action === 'list-like' ? 'PUT' : 'DELETE', `/lists/${change.listId}/like`);
			// Liked lists also feed Discover's top picks.
			for (const key of ['liked', 'discover']) invalidate(`${prefix()}${key}`);
			return;
	}
}
