<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { friendlyDate, SHOW_STATE_LABEL, type ComingUp, type ShowState } from '#lib/library.ts';
	import type { MediaType } from '#lib/media.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { openQuick } from '#lib/quick.svelte.ts';
	import WatchlistButton from './WatchlistButton.svelte';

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
		menu = true
	}: Props = $props();

	/** Long-press on phones (and right-click on desktop) opens the quick menu. */
	function openMenu(event: Event) {
		if (!menu) return;
		event.preventDefault();
		event.stopPropagation();
		openQuick({ type, id, title, year, posterPath });
	}

	// Started shows: finished (✓ Watched), in progress, caught up, or new since you caught up.
	const showState = $derived(
		type === 'show'
			? ((page.data.showStates as Record<number, ShowState> | undefined)?.[id] ?? null)
			: null
	);
	const stateClass: Record<ShowState, string> = {
		progress: 'bg-night text-white',
		'caught-up': 'bg-teal text-ink',
		'new-season': 'bg-pink text-ink',
		'new-episode': 'bg-pink text-ink'
	};

	const href = $derived(
		type === 'movie'
			? resolve('/movie/[id]', { id: String(id) })
			: resolve('/show/[id]', { id: String(id) })
	);
	const poster = $derived(tmdbImage(posterPath, 'w342'));
	const scoreClass = $derived(
		(score ?? 0) >= 75 ? 'bg-teal' : (score ?? 0) >= 55 ? 'bg-page' : 'bg-pink'
	);
</script>

<div class="group" oncontextmenu={openMenu} role="group">
	<div class="relative">
		<a
			{href}
			tabindex="-1"
			aria-hidden="true"
			class="relative block aspect-[2/3] overflow-hidden rounded-md bg-raised {comingUp
				? 'ring-3 ring-line'
				: ''}"
		>
			{#if poster}
				<img
					src={poster}
					alt=""
					loading="lazy"
					class="h-full w-full object-cover transition select-none [-webkit-touch-callout:none] group-hover:scale-105"
				/>
			{:else}
				<div class="flex h-full items-center justify-center p-2 text-center text-xs text-ink">
					{title}
				</div>
			{/if}
			{#if comingUp}
				<div class="absolute inset-x-0 bottom-0 bg-night px-2 py-1 text-white">
					<p class="text-xs font-bold">{friendlyDate(comingUp.date)}</p>
					<p class="truncate text-xs">{comingUp.label}</p>
				</div>
			{/if}
		</a>

		<div class="pointer-events-none absolute inset-x-1.5 top-1.5 flex justify-between gap-1">
			{#if watched}
				<span
					class="truncate rounded px-1.5 py-0.5 text-xs font-semibold {showState
						? stateClass[showState]
						: 'bg-night text-white'}"
				>
					{showState ? SHOW_STATE_LABEL[showState] : 'Watched'}
				</span>
			{/if}
			{#if score}
				<span
					class="ml-auto rounded px-1.5 py-0.5 text-xs font-bold text-ink {scoreClass}"
					title="Score out of 100"
				>
					{score}
				</span>
			{/if}
		</div>
		<!-- One-tap + (TV guide look), clear of the "coming up" banner. -->
		<div class="absolute right-0 {comingUp ? 'bottom-10' : 'bottom-0'}">
			<WatchlistButton {type} {id} {title} />
		</div>
	</div>

	<div class="mt-1.5 flex items-start">
		<a {href} class="min-w-0 flex-1">
			<p class="truncate text-[15px] leading-tight font-bold">{title}</p>
			<p class="text-[13px] text-ink-soft">
				{[type === 'movie' ? 'Film' : 'Show', year].filter(Boolean).join(', ')}
			</p>
		</a>
		{#if menu}
			<button
				type="button"
				onclick={openMenu}
				aria-label="More actions for {title}"
				title="More actions"
				class="-mt-1 -mr-1.5 flex h-9 w-7 shrink-0 items-center justify-center"
			>
				<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-current">
					<circle cx="8" cy="3.5" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle
						cx="8"
						cy="12.5"
						r="1.4"
					/>
				</svg>
			</button>
		{/if}
	</div>
</div>
