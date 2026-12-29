/**
 * A tapped poster grows into its title page (black glass look), using the
 * browser's View Transitions: two pictures with the same name on the old and
 * the new page are joined up. Only one picture may have the name at a time, so
 * the card gets it when it's tapped, not before.
 */
const NAME = 'poster';

/** The page the tapped card leads to, and its poster. */
let tapped: { path: string; src: string } | null = null;

function clearName() {
	for (const img of document.querySelectorAll<HTMLElement>('img[data-poster]')) {
		img.style.viewTransitionName = '';
		delete img.dataset.poster;
	}
}

/** Give a picture the shared name, taking it off any other. */
export function namePoster(img: HTMLElement) {
	clearName();
	img.dataset.poster = '';
	img.style.viewTransitionName = NAME;
}

/** On tap: remember which poster is about to grow. */
export function growFrom(event: MouseEvent, card: HTMLElement | undefined) {
	const link = event.currentTarget as HTMLAnchorElement;
	const img = card?.querySelector('img');
	// Opening in a new tab leaves this page alone.
	if (!img || event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0) return;
	namePoster(img);
	tapped = { path: link.pathname, src: img.src };
}

/** The poster on its way to this page, for the loading shapes. */
export const growingTo = (path: string) => (tapped?.path === path ? tapped.src : null);

/** Whether to animate going to this page: a poster led here, and the phone allows it. */
export function canGrow(path: string): boolean {
	return (
		tapped?.path === path &&
		'startViewTransition' in document &&
		!matchMedia('(prefers-reduced-motion: reduce)').matches
	);
}

export function grown() {
	tapped = null;
}
