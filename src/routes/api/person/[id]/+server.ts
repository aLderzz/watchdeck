/**
 * GET /api/person/[id]: an actor for Now playing (cast and info while
 * watching). One live TMDB call per tap; neither the server nor the phone keeps it.
 */
import { json } from '@sveltejs/kit';
import type { NowPerson, NowPersonTitle } from '#lib/kodi.ts';
import { ApiError, check } from '#lib/server/errors.ts';
import { getWatchedIds } from '#lib/server/library.ts';
import { fetchPerson } from '#lib/server/tmdb.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const id = Number(params.id);
	if (!Number.isInteger(id) || id <= 0) return json({ message: 'Not found.' }, { status: 404 });
	try {
		const [person, watched] = await Promise.all([fetchPerson(id), check(getWatchedIds)]);
		const ids = watched.ok ? watched.data : null;
		const titles = person.credits
			.toSorted((a, b) => b.votes - a.votes || (b.date ?? '').localeCompare(a.date ?? ''))
			.map((c): NowPersonTitle => ({
				type: c.type,
				id: c.id,
				title: c.title,
				// "2024, Nell": the first role, without its episode count.
				note: [c.year, c.roles[0]?.replace(/(^| · )\d+ eps$/, '')].filter(Boolean).join(', '),
				posterPath: c.posterPath,
				seen: !!(c.type === 'movie' ? ids?.movies : ids?.shows)?.has(c.id)
			}));
		const body: NowPerson = { name: person.name, profilePath: person.profilePath, titles };
		return json(body, { headers: { 'Cache-Control': 'no-store' } });
	} catch (err) {
		if (err instanceof ApiError) {
			return json({ message: err.message }, { status: err.status === 404 ? 404 : 502 });
		}
		throw err;
	}
};
