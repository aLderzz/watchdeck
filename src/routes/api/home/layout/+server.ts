/** POST /api/home/layout: save your Home sections and shelves (customisable Home, 0.10.0). */
import { layoutEndpoint } from '#lib/server/layout-endpoint.ts';

export const POST = layoutEndpoint('home');
