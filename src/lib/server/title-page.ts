/**
 * Shared load logic for /movie/[id] and /show/[id]: TMDB details (required)
 * plus MDBList ratings and your watch state (optional: the page still works
 * without them).
 */
import { error } from '@sveltejs/kit';
import { ApiError, check } from './errors';
import { getDroppedIds, getMoviePlays, getShowProgress, libraryStatus, type Play } from './library';
import { provider } from './providers';
import { getEpisodes, getTitle, type Episode, type MediaType } from './tmdb';

export type ShowState = {
	/** Episodes by season number (TMDB). */
	episodes: Record<number, Episode[]>;
	/** "season:episode" keys you've watched. */
	watched: string[];
	dropped: boolean;
};

/**
 * A show's episodes and which you've watched. Shared by the show page and
 * the episode page (0.7.0). Episode progress costs a tracker request, so it's
 * only asked for when the tracker says you've watched some of the show.
 */
export async function loadShowState(
	id: number,
	seasons: number[],
	watchedIt: boolean
): Promise<ShowState> {
	const [episodes, dropped] = await Promise.all([
		getEpisodes(id, seasons),
		watchedIt ? getDroppedIds() : new Set<number>()
	]);
	const today = new Date().toISOString().slice(0, 10);
	const aired = Object.values(episodes)
		.flat()
		.filter((e) => e.airDate && e.airDate <= today);
	const watched = watchedIt ? await getShowProgress(id, aired) : [];
	return { episodes, watched, dropped: dropped.has(id) };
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
		const watchedIt = status.ok && status.data.watched;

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
							watchedIt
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
