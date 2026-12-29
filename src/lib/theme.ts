/**
 * Light, dark or the phone's own setting (black glass look). The choice is a
 * cookie, so the server can put it on <html> before the page is sent and it
 * never flashes the wrong one. The colours themselves are in layout.css.
 */
export const THEMES = ['light', 'dark', 'auto'] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = 'dark';
export const THEME_NAMES: Record<Theme, string> = {
	light: 'Light',
	dark: 'Dark',
	auto: 'Match phone'
};

export const isTheme = (value: unknown): value is Theme =>
	(THEMES as readonly unknown[]).includes(value);

/** --color-page in layout.css: the browser reads the bar's colour from HTML, not CSS. */
const PAGE = { dark: '#121214', light: '#e6e6e8' };

/** The colour of the phone's status bar, to match the page. */
export function themeColourTags(theme: Theme): string {
	const tag = (colour: string, scheme?: string) =>
		`<meta name="theme-color" content="${colour}"${scheme ? ` media="(prefers-color-scheme: ${scheme})"` : ''} />`;
	if (theme !== 'auto') return tag(PAGE[theme]);
	return tag(PAGE.light, 'light') + tag(PAGE.dark, 'dark');
}

/** Change the page on screen straight away, without reloading it. */
export function showTheme(theme: Theme): void {
	document.documentElement.dataset.theme = theme;
	document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
	document.head.insertAdjacentHTML('beforeend', themeColourTags(theme));
}
