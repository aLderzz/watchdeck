import { loadTitle } from '#lib/server/title-page.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => loadTitle('movie', params.id);
