<script lang="ts">
	import LibraryGrid from '#lib/components/LibraryGrid.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Watchlist · Watchdeck</title>
</svelte:head>

<PageHeader title="Watchlist" />

{#if !data.items.ok}
	<p class="rounded-md border border-red-900 bg-red-950/40 p-4 text-sm">{data.items.message}</p>
{:else}
	<LibraryGrid items={data.items.data} canSortByAdded watched={data.watched} />
{/if}
