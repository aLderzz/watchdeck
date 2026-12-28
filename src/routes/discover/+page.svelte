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

{#each data.shelves as s, i (s.id)}
	<!-- Coloured bands, like a TV guide: plain, pink, plain, teal. -->
	<ShelfBlock {s} {watched} {watchlist} tone={([null, 'pink', null, 'teal'] as const)[i % 4]} />
{:else}
	<p class="mb-8 text-sm text-ink-soft">No shelves yet. Add some below.</p>
{/each}

<EditLayoutLink page="discover" />
