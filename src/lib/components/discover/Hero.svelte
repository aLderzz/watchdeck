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
	const now = $derived(items[index % items.length]);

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

{#if now}
	<!-- Top picks taking turns: the picture fades into the page, like Home's. -->
	<div
		class="mb-3"
		onmouseenter={() => (paused = true)}
		onmouseleave={() => (paused = false)}
		role="region"
		aria-label="Featured"
		aria-roledescription="carousel"
	>
		<div
			class="relative -mx-3 h-[240px] overflow-hidden bg-raised fade-down sm:mx-0 sm:h-[400px] sm:rounded-panel"
			aria-hidden="true"
		>
			{#each items as item, i (`${item.type}-${item.tmdbId}`)}
				{@const backdrop = tmdbImage(item.backdropPath ?? null, 'w1280')}
				{#if backdrop}
					<img
						src={backdrop}
						alt=""
						class="absolute inset-0 h-full w-full object-cover transition-opacity duration-700 {i ===
						index
							? ''
							: 'opacity-0'}"
					/>
				{/if}
			{/each}
		</div>
		<div class="relative -mt-[34px] flex items-center gap-3 glass px-4 py-[15px]">
			<div class="min-w-0 flex-1">
				<p class="truncate text-[15px] text-ink-soft">{now.note ?? 'Top pick for you'}</p>
				<h2 class="mt-0.5 truncate text-[23px]">{now.title}</h2>
				<p class="mt-0.5 truncate text-[15px] text-ink-soft">
					{[now.year, ...(now.genres ?? []).slice(0, 3)].filter(Boolean).join(', ')}
				</p>
				{#if items.length > 1}
					<div class="-ml-2 flex">
						{#each items as item, i (`dot-${item.type}-${item.tmdbId}`)}
							<button
								type="button"
								onclick={() => (index = i)}
								class="flex h-8 items-center px-1.5"
								aria-label="Show {item.title}"
								aria-current={i === index ? 'true' : undefined}
							>
								<span class="h-2 rounded-full {i === index ? 'w-5 bg-ink' : 'w-2 bg-line'}"></span>
							</button>
						{/each}
					</div>
				{/if}
			</div>
			<a
				href={hrefFor(now)}
				aria-label="View {now.title}"
				class="flex h-[46px] shrink-0 items-center rounded-pic bg-raised px-5 text-base font-medium ring-1 ring-line hover:bg-selected"
			>
				View
			</a>
		</div>
	</div>
{/if}
