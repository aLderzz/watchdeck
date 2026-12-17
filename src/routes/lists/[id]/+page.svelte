<script lang="ts">
	import LibraryGrid from '#lib/components/LibraryGrid.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { edit } from '#lib/edit.ts';
	import { trySave } from '#lib/toast.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Optimistic: flips straight away, back again if the save fails.
	let liked = $derived(data.liked);
	let saving = $state(false);

	async function toggleLike() {
		if (saving || liked === null) return;
		const liking = !liked;
		liked = liking;
		saving = true;
		const ok = await trySave(
			() => edit({ action: liking ? 'list-like' : 'list-unlike', listId: data.info.id }),
			liking ? 'List liked' : 'List unliked'
		);
		if (!ok) liked = !liking;
		saving = false;
	}
</script>

<svelte:head>
	<title>{data.info.name} · Watchdeck</title>
</svelte:head>

<PageHeader
	keepSubtitle
	title={data.info.name}
	subtitle="by {data.info.owner} · {data.items.length} titles"
/>

{#if liked !== null}
	<button
		type="button"
		onclick={toggleLike}
		disabled={saving}
		aria-pressed={liked}
		class="-mt-2 mb-6 rounded-md px-3 py-1.5 text-sm font-medium ring-1 transition disabled:opacity-60 {liked
			? 'bg-red-900/60 ring-red-700 hover:bg-red-900'
			: 'bg-zinc-800 ring-zinc-700 hover:bg-zinc-700'}"
	>
		{liked ? '♥ Liked' : '♡ Like list'}
	</button>
{/if}

<LibraryGrid items={data.items} watched={data.watched} />
