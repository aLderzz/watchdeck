/**
 * Page names for the phone header: main pages put their name
 * there instead of repeating it below. Other pages (a film, a list) and the
 * remote keep their own heading, and Home starts with its picture.
 */
const TITLES: Record<string, string> = {
	'/discover': 'Discover',
	'/calendar': 'Calendar',
	'/watchlist': 'Watchlist',
	'/up-next': 'Up Next',
	'/history': 'History',
	'/search': 'Search',
	'/more': 'More',
	'/settings': 'Settings'
};

/** The header's title for this path, or null when the page has its own heading. */
export const headerTitle = (path: string): string | null => TITLES[path] ?? null;
