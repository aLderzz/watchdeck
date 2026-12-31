/**
 * Editing your MDBList library (Phase 6), browser side. Every change goes
 * to our own /api/edit endpoint, which holds the API key and talks to
 * MDBList; the browser never sees the key.
 */
import type { MediaType } from './media';

/** An episode by TMDB season and episode number. */
export type EpisodeRef = { season: number; number: number };

/**
 * "I've watched this": the whole show, up to and including a season, or just
 * the newest episode. The server works out which episodes that is and leaves
 * out any you've already watched.
 */
export type ShowWatched = {
	action: 'show-watched';
	tmdbId: number;
	scope: 'all' | 'season' | 'latest';
	/** The last season to include, for scope 'season'. */
	season?: number;
	/** Record them as watched when you tapped, or on the day each one aired. */
	dates: 'now' | 'aired';
	/** When you tapped. The server fills it in. */
	watchedAt?: string;
};

/** Changes a tracker can make itself: "I've watched this" becomes episodes first. */
export type DirectEdit = Exclude<EditAction, ShowWatched>;

export type EditResult = {
	/** The server's time when it was saved (see watchlist.svelte.ts). */
	at: number;
	/** The service it's waiting for, when it couldn't be sent yet; else null. */
	waiting: string | null;
	/** Undoes a waiting "I've watched this", whose episodes aren't known yet. */
	waitingId?: string;
	/** What "I've watched this" ticked, for Undo. */
	marked?: EpisodeRef[];
};

/** Changes saved on the box that the tracker doesn't have yet. */
export type WaitingSummary = {
	count: number;
	/** Missed-watch checks still to do. Not shown: usually POV did record it. */
	checking: number;
	reason: string | null;
	/** Ones the service refused for good. */
	failed: { id: string; message: string }[];
};

export type EditAction =
	| { action: 'watchlist-add' | 'watchlist-remove'; type: MediaType; tmdbId: number }
	/** `watchedAt`: ISO date or date-time; omitted means now. */
	| { action: 'movie-watched'; tmdbId: number; watchedAt?: string }
	| { action: 'movie-unwatched'; tmdbId: number }
	| { action: 'play-remove'; type: MediaType; tmdbId: number; playId: number }
	/** `watchedAt` as for films; an episode's own time wins over it. */
	| {
			action: 'episodes-watched';
			tmdbId: number;
			episodes: (EpisodeRef & { watchedAt?: string })[];
			watchedAt?: string;
	  }
	| { action: 'episodes-unwatched'; tmdbId: number; episodes: EpisodeRef[] }
	| ShowWatched
	| { action: 'show-drop' | 'show-undrop'; tmdbId: number }
	| { action: 'list-like' | 'list-unlike'; listId: number };

/**
 * Send one change. Resolves when the tracker has accepted it, or when it's
 * saved on the box to send later (`waiting`); throws a readable Error if not.
 */
export function edit(change: EditAction): Promise<EditResult> {
	return post<EditResult>('/api/edit', change);
}

/** Try the waiting changes again (`now`: even if it's only just been tried). */
export function retryWaiting(now = false): Promise<WaitingSummary | null> {
	return post('/api/edit/waiting', { action: now ? 'retry-now' : 'retry' });
}

/** Forget one waiting change. */
export function removeWaiting(id: string): Promise<WaitingSummary | null> {
	return post('/api/edit/waiting', { action: 'remove', id });
}

async function post<T>(url: string, data: unknown): Promise<T> {
	let res: Response;
	try {
		res = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(data)
		});
	} catch {
		throw new Error("Couldn't reach Watchdeck. Is the server running?");
	}
	if (!res.ok) {
		const body = (await res.json().catch(() => null)) as { message?: string } | null;
		throw new Error(body?.message ?? `Save failed (HTTP ${res.status}).`);
	}
	return (await res.json()) as T;
}
