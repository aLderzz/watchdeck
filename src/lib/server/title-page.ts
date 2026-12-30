/**
 * Shared load logic for /movie/[id] and /show/[id]: TMDB details (required)
 * plus MDBList ratings and your watch state (optional: the page still works
 * without them).
 */
import { error } from '@sveltejs/kit';
import type { CheckResult } from '#lib/api-status.ts';
import { ApiError, check } from './errors';
import { getDroppedIds, getMoviePlays, getShowProgress, libraryStatus, type Play } from './library';
import { provider } from './providers';
import { getEpisodes, getTitle, type Episode, type MediaType } from './tmdb';
import { withWaitingEpisodes } from './waiting';

export type ShowState = {
	/** Episodes by season number (TMDB). */
	episodes: Record<number, Episode[]>;
	/** "season:episode" keys you've watched (empty when progressError is set). */
	watched: string[];
	/** Whether you've dropped the show; null when the tracker couldn't say. */
	dropped: boolean | null;
	/**
	 * Why your watched episodes couldn't be loaded (e.g. MDBList's daily
	 * limit is used up), or null. The episodes still show, from TMDB, but the
	 * page pauses ticking so nothing looks unwatched by mistake (0.7.1).
	 */
	progressError: string | null;
};

/**
 * A show's episodes and which you've watched. Shared by the show page and
 * the episode page (0.7.0). Episode progress costs a tracker request, so it's
 * only asked for when the tracker says you've watched some of the show.
 *
 * The episodes come from TMDB and are the only required part: the tracker
 * calls are checked on their own (0.7.1), so running out of MDBList requests
 * no longer hides the whole episode list.
 *
 * `watchedIt` is null when the tracker couldn't say whether you've watched
 * the show; `whyUnknown` then explains why.
 */
export async function loadShowState(
	id: number,
	seasons: number[],
	watchedIt: boolean | null,
	whyUnknown: string | null = null
): Promise<ShowState> {
	const [episodes, dropped] = await Promise.all([
		getEpisodes(id, seasons),
		watchedIt ? check(getDroppedIds) : Promise.resolve(null)
	]);
	const today = new Date().toISOString().slice(0, 10);
	const aired = Object.values(episodes)
		.flat()
		.filter((e) => e.airDate && e.airDate <= today);
	const progress = watchedIt
		? await check(() => getShowProgress(id, aired))
		: { ok: true as const, data: [] as string[] };
	return {
		episodes,
		watched: await withWaitingEpisodes(id, progress.ok ? progress.data : [], aired),
		dropped: watchedIt === false ? false : dropped?.ok ? dropped.data.has(id) : null,
		progressError: watchedIt === null ? whyUnknown : progress.ok ? null : progress.message
	};
}

/** Whether you've watched a title: null (plus the reason) when the tracker couldn't say. */
export function watchedOrUnknown(
	status: CheckResult<{ watched: boolean }>
): [watched: boolean | null, whyUnknown: string | null] {
	return status.ok ? [status.data.watched, null] : [null, status.message];
}

export async function loadTitle(type: MediaType, idParam: string) {
	const id = Number(idParam);
	if (!Number.isInteger(id) || id <= 0) error(404, 'Not found');

	// Start the optional requests together. check() never throws: it returns ok/error for the page.
	const ratings = check(() => provider().ratings(type, id));
	const library = check(() => libraryStatus(type, id));
	try {
		const title = await getTitle(type, id);
		const status = await library;
		const [watchedIt, whyUnknown] = watchedOrUnknown(status);

		// Plays (films) and episode progress (shows) cost an MDBList request,
		// so only ask when MDBList says you've watched it.
		const plays =
			type === 'movie' && watchedIt
				? check(() => getMoviePlays(id))
				: Promise.resolve({ ok: true as const, data: [] as Play[] });
		const show =
			type === 'show'
				? check(() =>
						loadShowState(
							id,
							title.seasons.map((s) => s.number),
							watchedIt,
							whyUnknown
						)
					)
				: Promise.resolve(null);

		return {
			title,
			ratings: await ratings,
			library: status,
			plays: await plays,
			show: await show
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) error(404, 'Not found');
		if (err instanceof ApiError) error(502, err.message);
		throw err;
	}
}
