/**
 * Editing your MDBList library (Phase 6), browser side. Every change goes
 * to our own /api/edit endpoint, which holds the API key and talks to
 * MDBList; the browser never sees the key.
 */
import type { MediaType } from './media';

/** An episode by TMDB season and episode number. */
export type EpisodeRef = { season: number; number: number };

export type EditAction =
	| { action: 'watchlist-add' | 'watchlist-remove'; type: MediaType; tmdbId: number }
	/** `watchedAt`: ISO date or date-time; omitted means now. */
	| { action: 'movie-watched'; tmdbId: number; watchedAt?: string }
	| { action: 'movie-unwatched'; tmdbId: number }
	| { action: 'play-remove'; type: MediaType; tmdbId: number; playId: number }
	| { action: 'episodes-watched' | 'episodes-unwatched'; tmdbId: number; episodes: EpisodeRef[] }
	| { action: 'show-drop' | 'show-undrop'; tmdbId: number }
	| { action: 'list-like' | 'list-unlike'; listId: number };

/**
 * Send one change. Resolves when the tracker has accepted it, with the server's
 * time (see watchlist.svelte.ts); throws a readable Error if not.
 */
export async function edit(change: EditAction): Promise<number> {
	let res: Response;
	try {
		res = await fetch('/api/edit', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(change)
		});
	} catch {
		throw new Error("Couldn't reach Watchdeck. Is the server running?");
	}
	if (!res.ok) {
		const body = (await res.json().catch(() => null)) as { message?: string } | null;
		throw new Error(body?.message ?? `Save failed (HTTP ${res.status}).`);
	}
	const body = (await res.json().catch(() => null)) as { at?: number } | null;
	return body?.at ?? 0;
}
