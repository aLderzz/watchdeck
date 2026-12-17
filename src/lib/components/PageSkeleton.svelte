<script lang="ts">
	/**
	 * Grey placeholder shapes shown while a slow page loads (Phase 11), so a
	 * tap gives instant feedback instead of a frozen screen.
	 */
	let { path }: { path: string } = $props();

	const kind = $derived(
		path === '/' || path.startsWith('/up-next')
			? 'cards'
			: /^\/(movie|show|person)\//.test(path)
				? 'title'
				: 'posters'
	);
</script>

<div class="animate-pulse" aria-busy="true" aria-label="Loading">
	<div class="mb-6 h-7 w-40 rounded bg-zinc-800"></div>
	{#if kind === 'cards'}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each { length: 6 }, i (i)}
				<div class="flex gap-3 rounded-lg bg-zinc-900 p-3 ring-1 ring-zinc-800">
					<div class="aspect-[2/3] w-20 rounded bg-zinc-800"></div>
					<div class="flex-1 space-y-2 py-1">
						<div class="h-4 w-2/3 rounded bg-zinc-800"></div>
						<div class="h-3 w-1/2 rounded bg-zinc-800"></div>
						<div class="mt-6 h-1.5 rounded bg-zinc-800"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if kind === 'title'}
		<div class="flex gap-4">
			<div class="aspect-[2/3] w-28 shrink-0 rounded-md bg-zinc-800 sm:w-48"></div>
			<div class="flex-1 space-y-3 pt-2">
				<div class="h-6 w-3/4 rounded bg-zinc-800"></div>
				<div class="h-4 w-1/2 rounded bg-zinc-800"></div>
				<div class="h-9 w-40 rounded bg-zinc-800"></div>
			</div>
		</div>
		<div class="mt-8 space-y-2">
			<div class="h-3 rounded bg-zinc-800"></div>
			<div class="h-3 rounded bg-zinc-800"></div>
			<div class="h-3 w-2/3 rounded bg-zinc-800"></div>
		</div>
	{:else}
		<div class="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
			{#each { length: 15 }, i (i)}
				<div>
					<div class="aspect-[2/3] rounded-md bg-zinc-800"></div>
					<div class="mt-2 h-3 w-3/4 rounded bg-zinc-800"></div>
				</div>
			{/each}
		</div>
	{/if}
</div>
