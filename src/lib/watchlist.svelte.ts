/**
 * The one-tap +: what's on your watchlist, for every poster.
 *
 * The layout load sends the ids of what's on your watchlist and which shows
 * you follow (`marks`). A tap changes the button straight away and saves in
 * the background; until a page load that began after the save brings fresh
 * marks, the tapped state here wins over the older marks.
 */
import { SvelteMap } from 'svelte/reactivity';
import { page } from '$app/state';
import { edit } from '#lib/edit.ts';
import type { MediaType } from '#lib/media.ts';
import { showToast } from '#lib/toast.svelte.ts';

export type WatchlistMarks = {
	/** Server time when these were read. */
	at: number;
	movies: number[];
	shows: number[];
	/** Shows you've started and not dropped: they show a tick, not a +. */
	following: number[];
};

export type WatchlistTitle = { type: MediaType; id: number; title: string };

type Tapped = {
	/** What you last asked for. */
	want: boolean;
	/** What the tracker has, as far as we know. */
	have: boolean;
	saving: boolean;
	/** Server time of the last save. */
	at: number;
};

const tapped = new SvelteMap<string, Tapped>();
const keyOf = (type: MediaType, id: number) => `${type}-${id}`;

/** Lookup sets, built once per answer: a page can have hundreds of posters. */
const built = new WeakMap<WatchlistMarks, { listed: Set<string>; following: Set<number> }>();

function marks() {
	const m = page.data.marks as WatchlistMarks | null | undefined;
	if (!m) return null;
	let sets = built.get(m);
	if (!sets) {
		sets = {
			listed: new Set([
				...m.movies.map((id) => keyOf('movie', id)),
				...m.shows.map((id) => keyOf('show', id))
			]),
			following: new Set(m.following)
		};
		built.set(m, sets);
	}
	return { at: m.at, ...sets };
}

/** On your watchlist? Null when the tracker couldn't say. */
export function isListed(type: MediaType, id: number): boolean | null {
	const m = marks();
	if (!m) return null;
	const key = keyOf(type, id);
	const t = tapped.get(key);
	return t && (t.saving || t.at > m.at) ? t.want : m.listed.has(key);
}

export function isFollowing(type: MediaType, id: number): boolean {
	return type === 'show' && !!marks()?.following.has(id);
}

/**
 * Add to or take off the watchlist. Quick taps (add, then Undo) are saved one
 * after another, so they can't reach the tracker in the wrong order.
 */
async function save(item: WatchlistTitle, want: boolean): Promise<void> {
	const key = keyOf(item.type, item.id);
	const now = tapped.get(key);
	if (now?.saving) {
		tapped.set(key, { ...now, want });
		return; // The loop below picks it up.
	}
	const have = isListed(item.type, item.id) ?? false;
	if (have === want) return;
	tapped.set(key, { want, have, saving: true, at: now?.at ?? 0 });
	for (;;) {
		const t = tapped.get(key)!;
		if (t.want === t.have) {
			tapped.set(key, { ...t, saving: false });
			return;
		}
		const sending = t.want;
		try {
			const { at, waiting } = await edit({
				action: sending ? 'watchlist-add' : 'watchlist-remove',
				type: item.type,
				tmdbId: item.id
			});
			tapped.set(key, { ...tapped.get(key)!, have: sending, at });
			if (waiting) {
				showToast(`Saved, waiting for ${waiting}`, false, {
					label: 'Undo',
					run: () => void save(item, !sending)
				});
			}
		} catch (err) {
			// Put the button back to what the tracker has.
			tapped.set(key, { ...t, want: t.have, saving: false });
			showToast(`Couldn't save: ${err instanceof Error ? err.message : String(err)}`, true);
			return;
		}
	}
}

/** The + (or tick) was tapped: change it now, and offer Undo. */
export function toggleWatchlist(item: WatchlistTitle): void {
	const adding = !isListed(item.type, item.id);
	navigator.vibrate?.(8);
	showToast(
		adding ? `Added ${item.title} to your watchlist` : `Removed ${item.title} from your watchlist`,
		false,
		{ label: 'Undo', run: () => void save(item, !adding) }
	);
	void save(item, adding);
}
