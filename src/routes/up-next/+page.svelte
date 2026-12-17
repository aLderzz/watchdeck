<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import UpNextCard from '#lib/components/UpNextCard.svelte';
	import { hasAired } from '#lib/library.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Only shows with an episode out now: MDBList also lists ones you're caught up
	// on whose next episode is still to come (e.g. a season airing next year).
	const items = $derived(data.upNext.ok ? data.upNext.data.filter((i) => hasAired(i)) : []);
</script>

<svelte:head>
	<title>Up Next · Watchdeck</title>
</svelte:head>

<PageHeader
	title="Up Next"
	subtitle="Shows you're partway through, with the next episode to watch."
/>

{#if !data.upNext.ok}
	<p class="rounded-md border border-red-900 bg-red-950/40 p-4 text-sm">{data.upNext.message}</p>
{:else if items.length === 0}
	<p class="py-12 text-center text-zinc-400">You're all caught up.</p>
{:else}
	<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
		{#each items as item (item.tmdbId)}
			<UpNextCard {item} />
		{/each}
	</div>
{/if}
