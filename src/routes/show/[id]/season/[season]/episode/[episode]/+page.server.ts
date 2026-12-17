import { loadEpisode } from '#lib/server/episode-page.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => loadEpisode(params);
