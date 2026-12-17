/**
 * Poster quick menu (Phase 11): long-press or ⋯ on any poster opens one shared
 * sheet with Play on Kodi, Trailer, watchlist and watched.
 */
import type { MediaType } from '#lib/media.ts';

export type QuickItem = {
	type: MediaType;
	id: number;
	title: string;
	year: number | null;
	posterPath: string | null;
};

export const quick = $state<{ item: QuickItem | null }>({ item: null });

export function openQuick(item: QuickItem) {
	navigator.vibrate?.(10);
	quick.item = item;
}
