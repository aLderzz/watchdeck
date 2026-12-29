import { error } from '@sveltejs/kit';
import { ApiError, check } from '#lib/server/errors.ts';
import { getWatchedIds } from '#lib/server/library.ts';
import { getPerson } from '#lib/server/tmdb.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) error(404, 'Not found');

	// Watched marks are optional: the page works without MDBList.
	const marks = check(async () => {
		const watched = await getWatchedIds();
		return {
			watched: [
				...[...watched.movies].map((m) => `movie-${m}`),
				...[...watched.shows].map((s) => `show-${s}`)
			]
		};
	});

	try {
		const person = await getPerson(id);
		const m = await marks;
		return {
			person,
			watched: m.ok ? m.data.watched : [],
			marksError: m.ok ? null : m.message
		};
	} catch (err) {
		if (err instanceof ApiError && err.status === 404) error(404, 'Not found');
		if (err instanceof ApiError) error(502, err.message);
		throw err;
	}
};
