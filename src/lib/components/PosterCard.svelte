<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { friendlyDate, SHOW_STATE_LABEL, type ComingUp, type ShowState } from '#lib/library.ts';
	import type { MediaType } from '#lib/media.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { openQuick } from '#lib/quick.svelte.ts';

	type Props = {
		type: MediaType;
		id: number;
		title: string;
		year: number | null;
		posterPath: string | null;
		/** MDBList score 0–100, shown as a corner badge. */
		score?: number | null;
		/** Highlights the card with a date banner. */
		comingUp?: ComingUp | null;
		watched?: boolean;
		onWatchlist?: boolean;
		/** Long-press / ⋯ opens the quick menu (default on). */
		menu?: boolean;
	};

	let {
		type,
		id,
		title,
		year,
		posterPath,
		score = null,
		comingUp = null,
		watched = false,
		onWatchlist = false,
		menu = true
	}: Props = $props();

	/** Long-press on phones (and right-click on desktop) opens the quick menu. */
	function openMenu(event: Event) {
		if (!menu) return;
		event.preventDefault();
		event.stopPropagation();
		openQuick({ type, id, title, year, posterPath });
	}

	// Watchlist changes go through the ⋯ menu now (Phase 12); this just shows the state.
	const listed = $derived(onWatchlist);

	// Started shows: finished (✓ Watched), in progress, caught up, or new since you caught up.
	const showState = $derived(
		type === 'show'
			? ((page.data.showStates as Record<number, ShowState> | undefined)?.[id] ?? null)
			: null
	);
	const stateClass: Record<ShowState, string> = {
		progress: 'bg-zinc-950/80',
		'caught-up': 'bg-sky-900/90',
		'new-season': 'bg-emerald-600/95',
		'new-episode': 'bg-emerald-600/95'
	};

	const href = $derived(
		type === 'movie'
			? resolve('/movie/[id]', { id: String(id) })
			: resolve('/show/[id]', { id: String(id) })
	);
	const poster = $derived(tmdbImage(posterPath, 'w342'));
	const scoreClass = $derived(
		score === null
			? ''
			: score >= 75
				? 'bg-emerald-600'
				: score >= 55
					? 'bg-amber-600'
					: 'bg-red-700'
	);
</script>

<div class="group relative" oncontextmenu={openMenu} role="group">
	<a {href} class="block">
		<div
			class="relative aspect-[2/3] overflow-hidden rounded-md bg-zinc-800 ring-1 transition group-hover:ring-red-500 {comingUp
				? 'ring-2 ring-sky-500'
				: 'ring-zinc-800'}"
		>
			{#if poster}
				<img
					src={poster}
					alt=""
					loading="lazy"
					class="h-full w-full object-cover transition select-none [-webkit-touch-callout:none] group-hover:scale-105"
				/>
			{:else}
				<div class="flex h-full items-center justify-center p-2 text-center text-xs text-zinc-500">
					{title}
				</div>
			{/if}

			{#if score}
				<span
					class="absolute top-1.5 right-1.5 rounded px-1.5 py-0.5 text-xs font-bold shadow {scoreClass}"
					title="MDBList score"
				>
					{score}
				</span>
			{/if}
			{#if watched && showState}
				<span
					class="absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[10px] font-medium {stateClass[
						showState
					]}"
				>
					{SHOW_STATE_LABEL[showState]}
				</span>
			{:else if watched}
				<span
					class="absolute top-1.5 left-1.5 rounded bg-zinc-950/80 px-1.5 py-0.5 text-[10px] font-medium"
				>
					✓ Watched
				</span>
			{:else if listed}
				<span
					class="absolute top-1.5 left-1.5 rounded bg-sky-600/90 px-1.5 py-0.5 text-[10px] font-medium"
				>
					Watchlist
				</span>
			{/if}
			{#if comingUp}
				<div class="absolute inset-x-0 bottom-0 bg-sky-600/95 px-2 py-1 text-center">
					<p class="text-xs font-bold">{friendlyDate(comingUp.date)}</p>
					<p class="truncate text-[10px]">{comingUp.label}</p>
				</div>
			{/if}
		</div>
		<p class="mt-2 truncate text-sm font-medium">{title}</p>
		<p class="text-xs text-zinc-500">{year ?? '—'} · {type === 'movie' ? 'Movie' : 'Show'}</p>
	</a>
	{#if menu}
		<button
			type="button"
			onclick={openMenu}
			aria-label="More actions for {title}"
			title="More actions"
			class="absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-zinc-950/80 text-white shadow ring-1 ring-zinc-600 hover:bg-zinc-800 {comingUp
				? 'bottom-[4.6rem]'
				: 'bottom-[3.6rem]'}"
		>
			<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-current">
				<circle cx="3.5" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle
					cx="12.5"
					cy="8"
					r="1.4"
				/>
			</svg>
		</button>
	{/if}
</div>
