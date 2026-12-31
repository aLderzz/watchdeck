/**
 * Edits on Trakt (Trakt integration, session 3): the same changes as on
 * MDBList (Phase 6), one Trakt request each. Trakt's sync calls take TMDB ids
 * directly, so no lookups are needed. server/edit.ts checks the request first
 * and drops the affected caches after.
 */
import type { DirectEdit, EpisodeRef } from '#lib/edit.ts';
import { send } from './client';

/** Episodes as Trakt's shows → seasons → episodes, optionally with a watch time. */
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

export async function editOnTrakt(change: DirectEdit): Promise<void> {
	switch (change.action) {
		case 'watchlist-add':
		case 'watchlist-remove': {
			const list = change.type === 'movie' ? 'movies' : 'shows';
			const path = change.action === 'watchlist-add' ? '/sync/watchlist' : '/sync/watchlist/remove';
			await send('POST', path, { [list]: [{ ids: { tmdb: change.tmdbId } }] });
			return;
		}
		case 'movie-watched':
			await send('POST', '/sync/history', {
				movies: [
					{ ids: { tmdb: change.tmdbId }, watched_at: change.watchedAt ?? new Date().toISOString() }
				]
			});
			return;
		case 'movie-unwatched':
			// Removing the film removes every play of it.
			await send('POST', '/sync/history/remove', { movies: [{ ids: { tmdb: change.tmdbId } }] });
			return;
		case 'play-remove':
			// Play ids are Trakt history ids (see moviePlays).
			await send('POST', '/sync/history/remove', { ids: [change.playId] });
			return;
		case 'episodes-watched': {
			// Each episode's own time, else one for the batch, as on MDBList.
			const at = change.watchedAt ?? new Date().toISOString();
			const episodes = change.episodes.map((e) => ({ watchedAt: at, ...e }));
			await send('POST', '/sync/history', showBody(change.tmdbId, episodes));
			return;
		}
		case 'episodes-unwatched':
			await send('POST', '/sync/history/remove', showBody(change.tmdbId, change.episodes));
			return;
		case 'show-drop':
		case 'show-undrop':
			await send(
				'POST',
				change.action === 'show-drop' ? '/users/hidden/dropped' : '/users/hidden/dropped/remove',
				{ shows: [{ ids: { tmdb: change.tmdbId } }] }
			);
			return;
		case 'list-like':
		case 'list-unlike':
			await send(change.action === 'list-like' ? 'POST' : 'DELETE', `/lists/${change.listId}/like`);
			return;
	}
}
