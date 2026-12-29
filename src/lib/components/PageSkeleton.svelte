<script lang="ts">
	import { growingTo, namePoster } from '#lib/grow.ts';

	/**
	 * Grey placeholder shapes shown while a slow page loads (Phase 11), so a
	 * tap gives instant feedback instead of a frozen screen.
	 */
	let { path }: { path: string } = $props();

	/** The poster you tapped, already on the phone, so it can be here at once. */
	const poster = $derived(growingTo(path));

	const kind = $derived(
		path === '/' || path.startsWith('/up-next')
			? 'cards'
			: /^\/(movie|show|person)\//.test(path)
				? 'title'
				: 'posters'
	);
</script>

<div class={poster ? '' : 'animate-pulse'} aria-busy="true" aria-label="Loading">
	{#if kind !== 'title'}<div class="mb-6 ml-1.5 h-7 w-40 rounded bg-raised sm:block"></div>{/if}
	{#if kind === 'cards'}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each { length: 6 }, i (i)}
				<div class="flex gap-3 glass p-3">
					<div class="aspect-[2/3] w-20 rounded bg-raised"></div>
					<div class="flex-1 space-y-2 py-1">
						<div class="h-4 w-2/3 rounded bg-raised"></div>
						<div class="h-3 w-1/2 rounded bg-raised"></div>
						<div class="mt-6 h-1.5 rounded bg-raised"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if kind === 'title'}
		<div class="flex gap-4 px-1">
			<div class="aspect-[2/3] w-[38%] max-w-[150px] shrink-0 rounded-pic bg-raised sm:max-w-48">
				{#if poster}
					<img
						src={poster}
						alt=""
						{@attach namePoster}
						class="h-full w-full rounded-pic object-cover"
					/>
				{/if}
			</div>
			<div class="flex-1 space-y-3 pt-2">
				<div class="h-6 w-3/4 rounded bg-raised"></div>
				<div class="h-4 w-1/2 rounded bg-raised"></div>
				<div class="h-9 w-40 rounded bg-raised"></div>
			</div>
		</div>
		<div class="mt-8 space-y-2">
			<div class="h-3 rounded bg-raised"></div>
			<div class="h-3 rounded bg-raised"></div>
			<div class="h-3 w-2/3 rounded bg-raised"></div>
		</div>
	{:else}
		<div class="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
			{#each { length: 15 }, i (i)}
				<div>
					<div class="aspect-[2/3] rounded-pic bg-raised"></div>
					<div class="mt-2 h-3 w-3/4 rounded bg-raised"></div>
				</div>
			{/each}
		</div>
	{/if}
</div>
