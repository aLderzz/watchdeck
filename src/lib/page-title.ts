/**
 * Page names for the phone header (TV guide look). Main pages put their name in
 * the header, beside Search, instead of repeating it below. Home shows the date,
 * like a TV guide. Other pages (a film, a list) keep their own heading.
 */
const TITLES: Record<string, string> = {
	'/discover': 'Discover',
	'/calendar': 'Calendar',
	'/watchlist': 'Watchlist',
	'/up-next': 'Up Next',
	'/history': 'History',
	'/search': 'Search',
	'/remote': 'Remote',
	'/settings': 'Settings'
};

/** The header's title for this path, or null when the page has its own heading. */
export function headerTitle(path: string, now = new Date()): string | null {
	if (path !== '/') return TITLES[path] ?? null;
	// Put together by hand: some browsers add a comma ("Sunday, 27 December").
	const part = (options: Intl.DateTimeFormatOptions) => now.toLocaleDateString('en-GB', options);
	return `${part({ weekday: 'long' })} ${now.getDate()} ${part({ month: 'long' })}`;
}
