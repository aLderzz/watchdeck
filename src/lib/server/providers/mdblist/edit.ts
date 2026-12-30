/**
 * Edits on MDBList (Phase 6): one MDBList request each. Moved out of
 * server/edit.ts in Trakt integration session 1; that file still checks the
 * request and drops the cached data the edit affects.
 */
import type { DirectEdit, EpisodeRef } from '#lib/edit.ts';
import { get, send } from './client';
import type { RawPlay } from './convert';

/** Group episodes into MDBList's shows → seasons → episodes shape. */
function showBody(tmdbId: number, episodes: (EpisodeRef & { watchedAt?: string })[]) {
	const seasons = new Map<number, { number: number; watched_at?: string }[]>();
	for (const e of episodes) {
		const list = seasons.get(e.season) ?? [];
		list.push(e.watchedAt ? { number: e.number, watched_at: e.watchedAt } : { number: e.number });
		seasons.set(e.season, list);
	}
	return {
		shows: [
			{
				ids: { tmdb: tmdbId },
				seasons: [...seasons].map(([number, eps]) => ({
					number,
					episodes: eps
				}))
			}
		]
	};
}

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

export async function editOnMdblist(change: DirectEdit): Promise<void> {
	switch (change.action) {
		case 'watchlist-add':
		case 'watchlist-remove': {
			const list = change.type === 'movie' ? 'movies' : 'shows';
			const verb = change.action === 'watchlist-add' ? 'add' : 'remove';
			await send('POST', `/watchlist/items/${verb}`, {
				[list]: [{ ids: { tmdb: change.tmdbId } }]
			});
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
			return;
		case 'movie-unwatched':
			await removePlays('movie', change.tmdbId, () => true);
			removeStrayPlaysLater('movie', change.tmdbId, () => true);
			// Also clear the flag: a play saved moments ago may not be in history yet.
			await send('POST', '/sync/watched/remove', { movies: [{ ids: { tmdb: change.tmdbId } }] });
			return;
		case 'play-remove':
			await send('POST', '/sync/watched/plays/remove', { play_ids: [change.playId] });
			return;
		case 'episodes-watched': {
			// MDBList records each episode as a play: at its own time ("When they
			// aired"), else one time for the batch.
			const at = change.watchedAt ?? new Date().toISOString();
			const episodes = change.episodes.map((e) => ({ watchedAt: at, ...e }));
			await send('POST', '/sync/watched', showBody(change.tmdbId, episodes));
			return;
		}
		case 'episodes-unwatched': {
			const wanted = new Set(change.episodes.map((e) => `${e.season}:${e.number}`));
			const match = (p: RawPlay) => wanted.has(`${p.season_num}:${p.episode_num}`);
			await removePlays('show', change.tmdbId, match);
			removeStrayPlaysLater('show', change.tmdbId, match);
			// Also clear the flags: plays saved moments ago (or beyond the 200 in history) aren't visible.
			await send('POST', '/sync/watched/remove', showBody(change.tmdbId, change.episodes));
			return;
		}
		case 'show-drop':
		case 'show-undrop':
			await send('POST', change.action === 'show-drop' ? '/sync/dropped' : '/sync/dropped/remove', {
				shows: [{ ids: { tmdb: change.tmdbId } }]
			});
			return;
		case 'list-like':
		case 'list-unlike':
			await send(change.action === 'list-like' ? 'PUT' : 'DELETE', `/lists/${change.listId}/like`);
			return;
	}
}
