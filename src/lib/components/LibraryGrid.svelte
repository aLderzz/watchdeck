<script lang="ts">
	import type { LibraryItem } from '#lib/library.ts';
	import PosterCard from './PosterCard.svelte';
	import PosterGrid from './PosterGrid.svelte';

	type Props = {
		items: LibraryItem[];
		/** Offer "Date added" sorting (watchlist only). */
		canSortByAdded?: boolean;
		/** Ids for "Watched" marks; omit to show none. */
		watched?: { movies: number[]; shows: number[] } | null;
	};

	let { items, canSortByAdded = false, watched = null }: Props = $props();

	type Kind = 'all' | 'movie' | 'show';
	type Sort = 'added' | 'release' | 'score' | 'title';

	let kind = $state<Kind>('all');
	// Only the initial default depends on the prop; the user changes it after that.
	// svelte-ignore state_referenced_locally
	let sort = $state<Sort>(canSortByAdded ? 'added' : 'score');

	const sorts = $derived(
		(
			[
				{ key: 'added', label: 'Date added' },
				{ key: 'release', label: 'Release date' },
				{ key: 'score', label: 'Score' },
				{ key: 'title', label: 'Title' }
			] as const
		).filter((s) => canSortByAdded || s.key !== 'added')
	);

	const counts = $derived({
		all: items.length,
		movie: items.filter((i) => i.type === 'movie').length,
		show: items.filter((i) => i.type === 'show').length
	});

	const time = (iso: string | null) => (iso ? Date.parse(iso) : 0);

	const shown = $derived(
		items
			.filter((i) => kind === 'all' || i.type === kind)
			.toSorted((a, b) => {
				switch (sort) {
					case 'added':
						return time(b.addedAt) - time(a.addedAt);
					case 'release':
						return time(b.releaseDate) - time(a.releaseDate);
					case 'score':
						return (b.score ?? -1) - (a.score ?? -1);
					case 'title':
						return a.title.localeCompare(b.title);
				}
			})
	);

	const watchedSet = $derived({
		movie: new Set(watched?.movies ?? []),
		show: new Set(watched?.shows ?? [])
	});
</script>

<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
	<div class="flex gap-1 rounded-md bg-zinc-900 p-1 text-sm">
		{#each [['all', 'All'], ['movie', 'Movies'], ['show', 'Shows']] as const as [key, label] (key)}
			<button
				type="button"
				onclick={() => (kind = key)}
				class="rounded px-3 py-1 {kind === key
					? 'bg-zinc-700 text-white'
					: 'text-zinc-400 hover:text-white'}"
			>
				{label} <span class="text-xs text-zinc-500">{counts[key]}</span>
			</button>
		{/each}
	</div>
	<label class="flex items-center gap-2 text-sm text-zinc-400">
		Sort
		<select
			bind:value={sort}
			class="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-zinc-100"
		>
			{#each sorts as s (s.key)}
				<option value={s.key}>{s.label}</option>
			{/each}
		</select>
	</label>
</div>

{#if shown.length === 0}
	<p class="py-12 text-center text-zinc-400">Nothing here.</p>
{:else}
	<PosterGrid>
		{#each shown as item (`${item.type}-${item.tmdbId}`)}
			<PosterCard
				type={item.type}
				id={item.tmdbId}
				title={item.title}
				year={item.year}
				posterPath={item.posterPath}
				score={item.score}
				comingUp={item.comingUp}
				watched={watchedSet[item.type].has(item.tmdbId)}
			/>
		{/each}
	</PosterGrid>
{/if}
