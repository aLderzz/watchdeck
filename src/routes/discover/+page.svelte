<script lang="ts">
	import Hero from '#lib/components/discover/Hero.svelte';
	import EditLayoutLink from '#lib/components/EditLayoutLink.svelte';
	import ShelfBlock from '#lib/components/discover/ShelfBlock.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const watched = $derived(new Set(data.watched));
	const watchlist = $derived(new Set(data.watchlist));
</script>

<svelte:head>
	<title>Discover · Watchdeck</title>
</svelte:head>

<Hero items={data.hero} />

<PageHeader title="Discover" subtitle="Picks for you, the charts, and what's coming." />

{#each data.shelves as s (s.id)}
	<ShelfBlock {s} {watched} {watchlist} />
{:else}
	<p class="mb-8 text-sm text-zinc-400">No shelves yet. Add some below.</p>
{/each}

<EditLayoutLink page="discover" />
