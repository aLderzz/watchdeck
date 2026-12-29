<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { growFrom } from '#lib/grow.ts';
	import { friendlyDate, SHOW_STATE_LABEL, type ComingUp, type ShowState } from '#lib/library.ts';
	import type { MediaType } from '#lib/media.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { openQuick } from '#lib/quick.svelte.ts';
	import PlayButton from './PlayButton.svelte';
	import WatchlistButton from './WatchlistButton.svelte';

	/**
	 * A poster: the picture, its title, one tag at most, and + or play (black
	 * glass look). The year, score and anything else are in the hold-down menu.
	 */
	type Props = {
		type: MediaType;
		id: number;
		title: string;
		year: number | null;
		posterPath: string | null;
		/** Score 0–100, shown in the menu. */
		score?: number | null;
		/** Tags the card with a date. */
		comingUp?: ComingUp | null;
		watched?: boolean;
		/** A short line for the menu, e.g. an actor's part. */
		note?: string | null;
		/** A play button in the corner instead of the +. */
		play?: boolean;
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
		note = null,
		play = false
	}: Props = $props();

	// Started shows: finished (Watched), in progress, caught up, or new since you caught up.
	const showState = $derived(
		type === 'show'
			? ((page.data.showStates as Record<number, ShowState> | undefined)?.[id] ?? null)
			: null
	);
	/** One tag: a date first, then something new, then how far you are. */
	const tag = $derived.by((): { text: string; red: boolean } | null => {
		if (comingUp) return { text: friendlyDate(comingUp.date), red: true };
		if (!watched) return null;
		return showState
			? { text: SHOW_STATE_LABEL[showState], red: showState.startsWith('new') }
			: { text: 'Watched', red: false };
	});

	const href = $derived(
		type === 'movie'
			? resolve('/movie/[id]', { id: String(id) })
			: resolve('/show/[id]', { id: String(id) })
	);
	const poster = $derived(tmdbImage(posterPath, 'w342'));

	let card = $state<HTMLElement>();

	function openMenu(event?: Event) {
		event?.preventDefault();
		openQuick({
			type,
			id,
			title,
			year,
			posterPath,
			details: [score ? `${score} out of 100` : null, comingUp?.label, note].filter(
				(d): d is string => !!d
			)
		});
	}

	/**
	 * Hold down for the menu. Android and mice send `contextmenu`; iPhones don't,
	 * so a timer covers them, and the tap that ends the hold is ignored.
	 */
	let timer: ReturnType<typeof setTimeout> | undefined;
	let start = { x: 0, y: 0 };
	let held = false;
	function press(e: PointerEvent) {
		held = false;
		if (e.pointerType !== 'touch' || (e.target as Element).closest('button')) return;
		start = { x: e.clientX, y: e.clientY };
		clearTimeout(timer);
		timer = setTimeout(() => {
			held = true;
			openMenu();
		}, 550);
	}
	const release = () => clearTimeout(timer);
	function move(e: PointerEvent) {
		if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) release();
	}
	function tap(e: MouseEvent) {
		if (held) {
			held = false;
			e.preventDefault();
			return;
		}
		growFrom(e, card);
	}
	$effect(() => release);
</script>

<div
	bind:this={card}
	oncontextmenu={(e) => {
		release();
		openMenu(e);
	}}
	onpointerdown={press}
	onpointermove={move}
	onpointerup={release}
	onpointercancel={release}
	onpointerleave={release}
	role="group"
	aria-label={title}
	class="[-webkit-touch-callout:none]"
>
	<div class="relative">
		<a
			{href}
			onclick={tap}
			tabindex="-1"
			aria-hidden="true"
			class="block aspect-[2/3] overflow-hidden rounded-pic bg-raised"
		>
			{#if poster}
				<img
					src={poster}
					alt=""
					loading="lazy"
					draggable="false"
					class="h-full w-full rounded-pic object-cover select-none"
				/>
			{:else}
				<span class="flex h-full items-center justify-center p-2 text-center text-sm">{title}</span>
			{/if}
		</a>
		{#if tag}
			<span
				class="pointer-events-none absolute top-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-lg px-2 py-0.5 text-[13px] font-semibold {tag.red
					? 'bg-play text-play-ink'
					: 'bg-on-art text-ink'}"
			>
				{tag.text}
			</span>
		{/if}
		<div class="absolute right-0 bottom-0">
			{#if play}
				<PlayButton
					target={type === 'movie' ? { type: 'movie', tmdbId: id } : { type: 'show', tmdbId: id }}
					variant="icon"
					what={title}
				/>
			{:else}
				<WatchlistButton {type} {id} {title} />
			{/if}
		</div>
	</div>
	<a {href} onclick={tap} class="mt-1.5 block truncate text-base leading-tight font-semibold">
		{title}
	</a>
</div>
