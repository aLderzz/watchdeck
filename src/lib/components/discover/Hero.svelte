<script lang="ts">
	import { resolve } from '$app/paths';
	import type { LibraryItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	type HeroItem = LibraryItem & { overview?: string };

	let { items }: { items: HeroItem[] } = $props();

	/** Seconds between slides. */
	const INTERVAL_MS = 7000;

	let index = $state(0);
	let paused = $state(false);

	// Rotate automatically unless the pointer is over the banner.
	$effect(() => {
		if (items.length < 2 || paused) return;
		const timer = setInterval(() => (index = (index + 1) % items.length), INTERVAL_MS);
		return () => clearInterval(timer);
	});

	const hrefFor = (i: HeroItem) =>
		i.type === 'movie'
			? resolve('/movie/[id]', { id: String(i.tmdbId) })
			: resolve('/show/[id]', { id: String(i.tmdbId) });
</script>

{#if items.length}
	<div
		class="relative -mx-4 mb-7 h-[38vh] min-h-64 overflow-hidden text-white sm:-mt-8 sm:h-[50vh] sm:max-h-[520px]"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		role="region"
		aria-label="Featured"
		aria-roledescription="carousel"
	>
		{#each items as item, i (`${item.type}-${item.tmdbId}`)}
			{@const backdrop = tmdbImage(item.backdropPath ?? null, 'w1280')}
			<div
				class="absolute inset-0 transition-opacity duration-700 {i === index
					? 'opacity-100'
					: 'pointer-events-none opacity-0'}"
				aria-hidden={i !== index}
			>
				{#if backdrop}
					<img src={backdrop} alt="" class="h-full w-full object-cover" />
				{/if}
				<div class="absolute inset-0 bg-gradient-to-t from-night via-night/60 to-transparent"></div>
				<div class="absolute inset-x-0 bottom-0 px-4 pb-10 sm:max-w-2xl sm:pb-12">
					{#if item.note}
						<p class="mb-1 text-[15px] font-semibold">
							{item.note}
						</p>
					{/if}
					<h2 class="text-[32px] leading-none sm:text-5xl">{item.title}</h2>
					<p class="mt-1.5 text-[15px]">
						{[item.year, ...(item.genres ?? []).slice(0, 3)].filter(Boolean).join(' · ')}
						{#if item.score}<span class="ml-2 rounded bg-teal px-1.5 text-sm font-bold text-ink">
								{item.score}
							</span>{/if}
					</p>
					{#if item.overview}
						<p class="mt-2 line-clamp-2 hidden text-[15px] sm:block">{item.overview}</p>
					{/if}
					<a
						href={hrefFor(item)}
						tabindex={i === index ? 0 : -1}
						class="mt-3 inline-flex h-11 items-center rounded-md bg-page px-5 text-[17px] font-bold text-ink"
					>
						View
					</a>
				</div>
			</div>
		{/each}

		{#if items.length > 1}
			<div class="absolute right-4 bottom-4 flex gap-1.5">
				{#each items as item, i (`dot-${item.type}-${item.tmdbId}`)}
					<button
						type="button"
						onclick={() => (index = i)}
						class="h-2 rounded-full transition-all {i === index
							? 'w-6 bg-white'
							: 'w-2 bg-white/40'}"
						aria-label="Show {item.title}"
					></button>
				{/each}
			</div>
		{/if}
	</div>
{/if}
