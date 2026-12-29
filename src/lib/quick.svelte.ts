/**
 * Poster quick menu (Phase 11): long-press on any poster opens one shared
 * sheet with Play on Kodi, Trailer, watchlist and watched.
 */
import type { MediaType } from '#lib/media.ts';

export type QuickItem = {
	type: MediaType;
	id: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	/** Extra facts for the menu, e.g. "82 out of 100" (black glass look). */
	details?: string[];
};

export const quick = $state<{ item: QuickItem | null }>({ item: null });

export function openQuick(item: QuickItem) {
	// Holding down can report twice on Android (the hold and its own menu event).
	if (quick.item?.type === item.type && quick.item.id === item.id) return;
	navigator.vibrate?.(10);
	quick.item = item;
}
