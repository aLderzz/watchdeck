/**
 * Build TMDB image URLs (browser-safe). TMDB's base URL is stable and public;
 * the /status page shows the value TMDB's /configuration currently reports.
 * Sizes: posters w92–w780, backdrops w300–w1280, profiles w45–h632, or "original".
 */
// VITE_TMDB_IMAGES is only set by `npm run try:pretend`, for its made-up artwork.
const BASE = (import.meta.env.VITE_TMDB_IMAGES as string) || 'https://image.tmdb.org/t/p/';

export function tmdbImage(path: string | null, size: string): string | null {
	return path ? `${BASE}${size}${path}` : null;
}
