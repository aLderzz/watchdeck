import { loadEditor } from '#lib/server/editor-load.ts';
import type { PageServerLoad } from './$types';

/** Edit Home (customisable Home, 0.10.0): Home's sections and shelves, and the lists you can add. */
export const load: PageServerLoad = () => loadEditor('home');
