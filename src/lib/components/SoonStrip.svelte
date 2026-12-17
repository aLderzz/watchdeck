<script lang="ts">
	import type { LibraryItem } from '#lib/library.ts';
	import PosterCard from './PosterCard.svelte';

	let { items }: { items: LibraryItem[] } = $props();
</script>

<!-- Horizontal strip of watchlist titles airing or releasing soon. -->
<div class="flex gap-4 overflow-x-auto pb-2">
	{#each items as item (`${item.type}-${item.tmdbId}`)}
		<div class="w-32 shrink-0 sm:w-36">
			<PosterCard
				type={item.type}
				id={item.tmdbId}
				title={item.title}
				year={item.year}
				posterPath={item.posterPath}
				score={item.score}
				comingUp={item.comingUp}
			/>
		</div>
	{/each}
</div>
