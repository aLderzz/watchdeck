import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Liked lists now live on Discover as shelves; individual list pages stay at /lists/[id].
export const load: PageServerLoad = () => redirect(308, '/discover');
