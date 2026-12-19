import { loadEditor } from '#lib/server/editor-load.ts';
import type { PageServerLoad } from './$types';

/** The shelf editor (customisable Discover, 0.6.0): your layout and the lists you can add. */
export const load: PageServerLoad = () => loadEditor('discover');
