/** POST /api/discover/layout: save your Discover shelves (customisable Discover, 0.6.0). */
import { layoutEndpoint } from '#lib/server/layout-endpoint.ts';

export const POST = layoutEndpoint('discover');
