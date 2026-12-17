/** GET /api/title?type=movie|show&id=…: what the poster quick menu needs. */
import { json } from '@sveltejs/kit';
import { check } from '#lib/server/errors.ts';
import { libraryStatus } from '#lib/server/library.ts';
import { getTitle } from '#lib/server/tmdb.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const type = url.searchParams.get('type');
	const id = Number(url.searchParams.get('id'));
	if ((type !== 'movie' && type !== 'show') || !Number.isInteger(id) || id <= 0) {
		return json({ message: 'Unknown title.' }, { status: 400 });
	}
	const [title, status] = await Promise.all([
		check(() => getTitle(type, id)),
		check(() => libraryStatus(type, id))
	]);
	return json({
		trailerUrl: title.ok ? title.data.trailerUrl : null,
		releaseDate: title.ok ? title.data.releaseDate : null,
		onWatchlist: status.ok ? status.data.onWatchlist : null,
		watched: status.ok ? status.data.watched : null
	});
};
