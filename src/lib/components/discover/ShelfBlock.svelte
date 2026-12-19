<script lang="ts">
	import type { LibraryItem } from '#lib/library.ts';
	import type { ShelfView } from '#lib/server/shelf-views.ts';
	import { loadSwitches, setSwitch, switches, type ChartKind } from '#lib/shelf-switches.svelte.ts';
	import Shelf from './Shelf.svelte';

	/**
	 * One shelf from a layout, drawn with its switches (films or shows, which
	 * streaming service). Moved out of the Discover page in 0.10.0 so Home can
	 * show the same shelves.
	 */
	type Props = { s: ShelfView; watched: Set<string>; watchlist: Set<string> };
	let { s, watched, watchlist }: Props = $props();

	$effect(() => loadSwitches());

	const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;

	/** Films or shows on a chart shelf: fixed by the shelf's options, or the switch. */
	const kind = $derived<ChartKind>(
		s.media === 'movie'
			? 'movies'
			: s.media === 'show'
				? 'shows'
				: (switches[s.id]?.kind ?? 'shows')
	);

	/** The streaming charts on a services shelf. */
	const charts = $derived(s.kind === 'services' ? s.charts : []);
	// Fall back to the first service if the saved one has no chart today.
	const chart = $derived(charts.find((c) => c.code === switches[s.id]?.service) ?? charts[0]);

	function shown(items: LibraryItem[]) {
		return items
			.filter(
				(i) =>
					!(s.kind === 'items' && s.media !== 'both' && i.type !== s.media) &&
					!(s.hideWatched && watched.has(k(i))) &&
					!(s.hideWatchlisted && watchlist.has(k(i)))
			)
			.slice(0, s.limit);
	}
</script>

{#snippet kindToggle()}
	{#if s.media === 'both'}
		<div class="flex shrink-0 gap-1 rounded-md bg-zinc-900 p-1 text-xs">
			{#each [['shows', 'Shows'], ['movies', 'Films']] as const as [value, label] (value)}
				<button
					type="button"
					onclick={() => setSwitch(s.id, { kind: value })}
					class="rounded px-2 py-0.5 {kind === value
						? 'bg-zinc-700 text-white'
						: 'text-zinc-400 hover:text-white'}"
				>
					{label}
				</button>
			{/each}
		</div>
	{/if}
{/snippet}

{#if s.error}
	<section class="mb-8">
		<h2 class="truncate text-lg font-semibold">{s.title}</h2>
		<p class="text-xs text-red-400">Couldn't load this shelf: {s.error}</p>
	</section>
{:else if s.kind === 'items'}
	<Shelf
		title={s.title}
		subtitle={s.subtitle}
		items={shown(s.items)}
		ranked={s.ranked}
		{watched}
		{watchlist}
	/>
{:else if s.kind === 'pair'}
	<Shelf
		title={s.title}
		subtitle={s.subtitle}
		items={shown(kind === 'movies' ? s.movies : s.shows)}
		ranked={s.ranked}
		{watched}
		{watchlist}
	>
		{#snippet actions()}
			{@render kindToggle()}
		{/snippet}
	</Shelf>
{:else if chart}
	<Shelf
		title={s.named
			? s.title
			: chart.kind === 'top10'
				? `Top 10 on ${chart.name}`
				: `Popular on ${chart.name}`}
		subtitle={chart.kind === 'top10' ? 'This week in the UK' : 'Most popular right now'}
		items={shown(kind === 'movies' ? chart.movies : chart.shows)}
		ranked
		{watched}
		{watchlist}
	>
		{#snippet actions()}
			{@render kindToggle()}
		{/snippet}
		{#snippet controls()}
			<div class="-mx-4 mb-3 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 text-sm">
				{#each charts as c (c.code)}
					<button
						type="button"
						onclick={() => setSwitch(s.id, { service: c.code })}
						class="shrink-0 rounded-full px-3 py-1 ring-1 {c.code === chart.code
							? 'bg-white text-black ring-white'
							: 'text-zinc-300 ring-zinc-700 hover:text-white hover:ring-zinc-500'}"
					>
						{c.name}
					</button>
				{/each}
			</div>
		{/snippet}
	</Shelf>
{/if}
