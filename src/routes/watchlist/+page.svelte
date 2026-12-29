<script lang="ts">
	import LibraryGrid from '#lib/components/LibraryGrid.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { isListed } from '#lib/watchlist.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Minus what you've just taken off, so it goes at once (Undo brings it back). */
	const items = $derived(
		data.items.ok ? data.items.data.filter((i) => isListed(i.type, i.tmdbId) !== false) : []
	);
</script>

<svelte:head>
	<title>Watchlist · Watchdeck</title>
</svelte:head>

<PageHeader title="Watchlist" />

{#if !data.items.ok}
	<p class="glass p-4 text-sm">{data.items.message}</p>
{:else}
	<LibraryGrid {items} canSortByAdded watched={data.watched} />
{/if}
