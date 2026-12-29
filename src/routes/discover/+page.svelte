<script lang="ts">
	import Backdrop from '#lib/components/Backdrop.svelte';
	import Hero from '#lib/components/discover/Hero.svelte';
	import EditLayoutLink from '#lib/components/EditLayoutLink.svelte';
	import ShelfBlock from '#lib/components/discover/ShelfBlock.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const watched = $derived(new Set(data.watched));
	const watchlist = $derived(new Set(data.watchlist));
</script>

<svelte:head>
	<title>Discover · Watchdeck</title>
</svelte:head>

<Backdrop src={tmdbImage(data.hero[0]?.backdropPath ?? null, 'w1280')} />

<PageHeader title="Discover" subtitle="Picks for you, the charts, and what's coming." />

<Hero items={data.hero} />

{#each data.shelves as s (s.id)}
	<ShelfBlock {s} {watched} {watchlist} />
{:else}
	<p class="mb-8 text-sm text-ink-soft">No shelves yet. Add some below.</p>
{/each}

<EditLayoutLink page="discover" />
