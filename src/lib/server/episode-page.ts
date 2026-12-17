/**
 * Load logic for the episode page, /show/[id]/season/[s]/episode/[e]
 * (episode pages, 0.7.0): TMDB's episode details (required), plus the
 * show's episode list for previous/next and your watched state (optional).
 */
import { error } from '@sveltejs/kit';
import type { EpisodeRef } from '#lib/edit.ts';
import { ApiError, check } from './errors';
import { libraryStatus } from './library';
import { loadShowState, watchedOrUnknown } from './title-page';
import { getEpisodeDetails, getTitle, type Episode } from './tmdb';

/** Small bits of the show for the episode page's header and links. */
export type EpisodeShow = {
	id: number;
	title: string;
	posterPath: string | null;
	backdropPath: string | null;
};

export type EpisodeProgress = {
	watched: boolean;
	/** Aired episodes before this one you haven't watched, for "Watched up to here". */
	earlierUnwatched: EpisodeRef[];
	/** The show's next aired episode you haven't watched, after this one. */
	nextUnwatched: Episode | null;
};

function positive(param: string, allowZero = false): number {
	const n = Number(param);
	if (!Number.isInteger(n) || n < (allowZero ? 0 : 1)) error(404, 'Not found');
	return n;
}

export async function loadEpisode(params: { id: string; season: string; episode: string }) {
	const id = positive(params.id);
	// Season 0 is "Specials" on TMDB: they get a page too, just no previous/next.
	const season = positive(params.season, true);
	const number = positive(params.episode);

	const library = check(() => libraryStatus('show', id));
	try {
		const [show, episode] = await Promise.all([
			getTitle('show', id),
			getEpisodeDetails(id, season, number)
		]);
		const status = await library;
		const [watchedIt, whyUnknown] = watchedOrUnknown(status);

		const state = await check(() =>
			loadShowState(
				id,
				show.seasons.map((s) => s.number),
				watchedIt,
				whyUnknown
			)
		);

		// Previous/next across the regular seasons, in order.
		const all = state.ok ? show.seasons.flatMap((s) => state.data.episodes[s.number] ?? []) : [];
		const i = all.findIndex((e) => e.season === season && e.number === number);
		const prev = i > 0 ? all[i - 1] : null;
		const next = i >= 0 && i < all.length - 1 ? all[i + 1] : null;

		let progress: EpisodeProgress | null = null;
		// No watched state (e.g. MDBList's daily limit reached): no tick, just the note.
		if (state.ok && !state.data.progressError) {
			const today = new Date().toISOString().slice(0, 10);
			const seen = new Set(state.data.watched);
			const key = (e: Episode) => `${e.season}:${e.number}`;
			const aired = (e: Episode) => !!e.airDate && e.airDate <= today;
			progress = {
				watched: seen.has(`${season}:${number}`),
				earlierUnwatched: (i >= 0 ? all.slice(0, i) : [])
					.filter((e) => aired(e) && !seen.has(key(e)))
					.map((e) => ({ season: e.season, number: e.number })),
				nextUnwatched:
					(i >= 0 ? all.slice(i + 1) : []).find((e) => aired(e) && !seen.has(key(e))) ?? null
			};
		}

		return {
			show: {
				id: show.id,
				title: show.title,
				posterPath: show.posterPath,
				backdropPath: show.backdropPath
			} satisfies EpisodeShow,
			episode,
			prev,
			next,
			progress,
			progressError: state.ok ? state.data.progressError : state.message
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) error(404, 'Not found');
		if (err instanceof ApiError) error(502, err.message);
		throw err;
	}
}
