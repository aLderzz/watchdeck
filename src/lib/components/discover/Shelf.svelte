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
		/** A coloured band behind the shelf (Discover, TV guide look). */
		tone?: 'pink' | 'teal' | null;
	};

	let {
		title,
		subtitle,
		items,
		ranked = false,
		actions,
		controls,
		watched,
		tone = null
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
	<section
		class="mb-7 {tone
			? `-mx-4 px-4 pt-4 pb-3 sm:rounded-lg ${tone === 'pink' ? 'block-pink' : 'block-teal'}`
			: ''}"
	>
		<div class="mb-3 flex items-end justify-between gap-3">
			<div class="min-w-0">
				<h2 class="truncate text-[27px] font-semibold">{title}</h2>
				{#if subtitle}<p class="truncate text-sm text-ink-soft">{subtitle}</p>{/if}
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
								class="mr-0.5 pb-9 font-display text-7xl leading-none font-bold"
								aria-hidden="true"
							>
								{i + 1}
							</span>
						{/if}
						<div class="w-[124px] sm:w-36">
							<PosterCard
								type={item.type}
								id={item.tmdbId}
								title={item.title}
								year={item.year}
								posterPath={item.posterPath}
								score={item.score}
								comingUp={item.comingUp}
								watched={watched?.has(k(item)) ?? false}
							/>
							{#if item.note}<p class="truncate text-[12px] text-ink-soft">{item.note}</p>{/if}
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
						class="absolute top-[38%] z-10 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-night text-2xl leading-none text-white shadow-lg ring-1 ring-line transition hover:bg-night/90 sm:flex {position}"
					>
						{arrow}
					</button>
				{/if}
			{/each}
		</div>
	</section>
{/if}
