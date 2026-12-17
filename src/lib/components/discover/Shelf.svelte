<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { LibraryItem } from '#lib/library.ts';
	import PosterCard from '../PosterCard.svelte';

	type Props = {
		title: string;
		subtitle?: string;
		items: LibraryItem[];
		/** Show big rank numbers (Top 10 style), counting what is shown. */
		ranked?: boolean;
		/** Extra controls on the right of the heading (e.g. a toggle or "See all"). */
		actions?: Snippet;
		/** A row of controls under the heading (e.g. service buttons). */
		controls?: Snippet;
		watched?: Set<string>;
		watchlist?: Set<string>;
	};

	let {
		title,
		subtitle,
		items,
		ranked = false,
		actions,
		controls,
		watched,
		watchlist
	}: Props = $props();

	const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;

	// Desktop arrows: a mouse can't swipe, and the scrollbar is hidden.
	let scroller = $state<HTMLDivElement>();
	let canBack = $state(false);
	let canForward = $state(false);

	function update() {
		if (!scroller) return;
		canBack = scroller.scrollLeft > 4;
		canForward = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 4;
	}

	function page(direction: 1 | -1) {
		scroller?.scrollBy({ left: direction * scroller.clientWidth * 0.85, behavior: 'smooth' });
	}

	// Re-check when the items change (toggles, hide watched) or the window resizes.
	$effect(() => {
		void items.length;
		if (scroller) scroller.scrollLeft = 0;
		update();
	});
</script>

<svelte:window onresize={update} />

{#if items.length}
	<section class="mb-8">
		<div class="mb-3 flex items-end justify-between gap-3">
			<div class="min-w-0">
				<h2 class="truncate text-lg font-semibold">{title}</h2>
				{#if subtitle}<p class="truncate text-xs text-zinc-400">{subtitle}</p>{/if}
			</div>
			{@render actions?.()}
		</div>
		{@render controls?.()}
		<!-- Swipe sideways on phones (scrollbar hidden); arrows on wider screens. -->
		<div class="relative">
			<div
				bind:this={scroller}
				onscroll={update}
				class="-mx-4 flex [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-2"
			>
				{#each items as item, i (k(item))}
					<div class="flex shrink-0 items-end">
						{#if ranked}
							<span
								class="-mr-3 text-7xl leading-none font-black text-zinc-800 [-webkit-text-stroke:2px_#52525b]"
								aria-hidden="true"
							>
								{i + 1}
							</span>
						{/if}
						<div class="w-28 sm:w-36">
							<PosterCard
								type={item.type}
								id={item.tmdbId}
								title={item.title}
								year={item.year}
								posterPath={item.posterPath}
								score={item.score}
								comingUp={item.comingUp}
								watched={watched?.has(k(item)) ?? false}
								onWatchlist={watchlist?.has(k(item)) ?? false}
							/>
							{#if item.note}<p class="truncate text-[10px] text-sky-400">{item.note}</p>{/if}
						</div>
					</div>
				{/each}
			</div>
			{#each [[-1, canBack, 'left-0 -translate-x-1/2', 'Scroll back', '‹'], [1, canForward, 'right-0 translate-x-1/2', 'Scroll forward', '›']] as const as [direction, show, position, label, arrow] (direction)}
				{#if show}
					<button
						type="button"
						onclick={() => page(direction)}
						aria-label={label}
						class="absolute top-[38%] z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-zinc-900/90 text-2xl leading-none text-white shadow-lg ring-1 ring-zinc-700 transition hover:bg-zinc-700 sm:flex {position}"
					>
						{arrow}
					</button>
				{/if}
			{/each}
		</div>
	</section>
{/if}
