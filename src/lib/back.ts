/**
 * Is there a page of ours behind this one? For the header's Back button on
 * phones: an app opened from the home screen has no other.
 *
 * SvelteKit numbers each history entry, in the entry itself, so the number is
 * still there after a reload (pull-to-refresh, a new version). The first
 * number in this tab is kept in sessionStorage, which lasts as long as the
 * tab: anything above it has one of our pages behind it.
 */
const FIRST_KEY = 'watchdeck:first-page';

/** SvelteKit's own number. If a later version moves it, Back goes to Home instead. */
function here(): number | null {
	const index = (history.state as Record<string, { historyIndex?: number } | undefined> | null)?.[
		'sveltekit:metadata'
	]?.historyIndex;
	return typeof index === 'number' ? index : null;
}

/** Remember where this tab started (called after each navigation; only the first counts). */
export function noteFirstPage(): void {
	const index = here();
	if (index !== null && sessionStorage.getItem(FIRST_KEY) === null) {
		sessionStorage.setItem(FIRST_KEY, String(index));
	}
}

export function canGoBack(): boolean {
	const index = here();
	const first = sessionStorage.getItem(FIRST_KEY);
	return index !== null && first !== null && index > Number(first);
}
