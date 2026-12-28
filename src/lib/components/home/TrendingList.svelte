<script lang="ts">
	import { resolve } from '$app/paths';
	import { TRENDING_COUNT } from '#lib/home.ts';
	import type { LibraryItem } from '#lib/library.ts';
	import WatchlistButton from '../WatchlistButton.svelte';

	/** Home's trending rows (TV guide look). `null` draws empty rows while they load. */
	type Props = { items: Pick<LibraryItem, 'type' | 'tmdbId' | 'title' | 'year'>[] | null };
	let { items }: Props = $props();

	const href = (i: { type: string; tmdbId: number }) =>
		i.type === 'movie'
			? resolve('/movie/[id]', { id: String(i.tmdbId) })
			: resolve('/show/[id]', { id: String(i.tmdbId) });
</script>

{#if items}
	{#each items as item (`${item.type}-${item.tmdbId}`)}
		<div class="flex h-[58px] items-center gap-3 border-t-2 border-line">
			<a href={href(item)} class="flex h-full min-w-0 flex-1 items-center gap-3">
				<span class="line-clamp-2 min-w-0 flex-1 text-lg leading-tight font-bold">
					{item.title}
				</span>
				<span class="shrink-0 text-[15px] font-semibold">
					{[item.type === 'movie' ? 'Film' : 'Show', item.year].filter(Boolean).join(', ')}
				</span>
			</a>
			<WatchlistButton type={item.type} id={item.tmdbId} title={item.title} />
		</div>
	{/each}
{:else}
	{#each { length: TRENDING_COUNT }, i (i)}
		<div class="h-[58px] border-t-2 border-line" aria-hidden="true"></div>
	{/each}
{/if}
