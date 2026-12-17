<script lang="ts">
	import Hero from '#lib/components/discover/Hero.svelte';
	import Shelf from '#lib/components/discover/Shelf.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { LibraryItem } from '#lib/library.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const HIDE_KEY = 'watchdeck:discover:hideWatched';
	const CHART_KEY = 'watchdeck:discover:chart';

	/** Hide titles you've watched (on by default, remembered in this browser). */
	let hideWatched = $state(true);
	let hideWatchlisted = $state(false);

	type Kind = 'movies' | 'shows';
	type Row = 'top10' | 'trending' | 'mostWatched';

	/** Top 10 service, and films or shows for each chart row (remembered in this browser). */
	let service = $state('nfx');
	let kinds = $state<Record<Row, Kind>>({
		top10: 'shows',
		trending: 'shows',
		mostWatched: 'shows'
	});

	$effect(() => {
		const saved = localStorage.getItem(HIDE_KEY);
		if (saved !== null) hideWatched = saved === 'true';
		try {
			const saved = JSON.parse(localStorage.getItem(CHART_KEY) ?? '{}') as {
				service?: unknown;
				kinds?: Partial<Record<Row, unknown>>;
			};
			if (typeof saved.service === 'string') service = saved.service;
			for (const row of ['top10', 'trending', 'mostWatched'] as const) {
				const kind = saved.kinds?.[row];
				if (kind === 'movies' || kind === 'shows') kinds[row] = kind;
			}
		} catch {
			// Ignore a corrupt saved value; the defaults stand.
		}
	});

	function toggleHideWatched() {
		hideWatched = !hideWatched;
		localStorage.setItem(HIDE_KEY, String(hideWatched));
	}

	function save() {
		localStorage.setItem(CHART_KEY, JSON.stringify({ service, kinds }));
	}

	const watched = $derived(new Set(data.watched));
	const watchlist = $derived(new Set(data.watchlist));
	const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;
	const visible = (items: LibraryItem[]) =>
		items.filter(
			(i) => !(hideWatched && watched.has(k(i))) && !(hideWatchlisted && watchlist.has(k(i)))
		);

	// Fall back to the first service if the saved one has no chart today.
	const chart = $derived(data.charts.find((c) => c.code === service) ?? data.charts[0]);
</script>

<svelte:head>
	<title>Discover · Watchdeck</title>
</svelte:head>

<Hero items={data.hero} />

<PageHeader title="Discover" subtitle="Picks for you, the charts, and what's coming." />

<div class="mb-8 flex flex-wrap gap-2">
	<Chip pressed={hideWatched} onclick={toggleHideWatched}>Hide watched</Chip>
	<Chip pressed={hideWatchlisted} onclick={() => (hideWatchlisted = !hideWatchlisted)}>
		Hide watchlisted
	</Chip>
</div>

{#if data.error && !data.error.ok}
	<p class="mb-6 rounded-md border border-red-900 bg-red-950/40 p-3 text-sm">
		Some shelves are unavailable: {data.error.message}
	</p>
{/if}

<Shelf
	title="Top picks for you"
	subtitle="From what you watch, the lists you like, and your favourite genres"
	items={visible(data.topPicks)}
	{watched}
	{watchlist}
/>

{#if chart}
	<Shelf
		title={chart.kind === 'top10' ? `Top 10 on ${chart.name}` : `Popular on ${chart.name}`}
		subtitle={chart.kind === 'top10' ? 'This week in the UK' : 'Most popular right now'}
		items={kinds.top10 === 'movies' ? chart.movies : chart.shows}
		ranked
		{watched}
		{watchlist}
	>
		{#snippet actions()}
			{@render kindToggle('top10')}
		{/snippet}
		{#snippet controls()}
			<div class="-mx-4 mb-3 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 text-sm">
				{#each data.charts as c (c.code)}
					<button
						type="button"
						onclick={() => {
							service = c.code;
							save();
						}}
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

{#snippet kindToggle(row: Row)}
	<div class="flex shrink-0 gap-1 rounded-md bg-zinc-900 p-1 text-xs">
		{#each [['shows', 'Shows'], ['movies', 'Films']] as const as [kind, label] (kind)}
			<button
				type="button"
				onclick={() => {
					kinds[row] = kind;
					save();
				}}
				class="rounded px-2 py-0.5 {kinds[row] === kind
					? 'bg-zinc-700 text-white'
					: 'text-zinc-400 hover:text-white'}"
			>
				{label}
			</button>
		{/each}
	</div>
{/snippet}

<Shelf
	title="Trending"
	subtitle="What everyone's watching right now"
	items={visible(data.trending[kinds.trending])}
	{watched}
	{watchlist}
>
	{#snippet actions()}
		{@render kindToggle('trending')}
	{/snippet}
</Shelf>

<Shelf
	title="Most watched"
	subtitle="The most-watched titles this week"
	items={visible(data.mostWatched[kinds.mostWatched])}
	ranked
	{watched}
	{watchlist}
>
	{#snippet actions()}
		{@render kindToggle('mostWatched')}
	{/snippet}
</Shelf>

<Shelf
	title="Most anticipated for you"
	subtitle="Unreleased films and new shows, ranked by hype, your taste and the makers' track record"
	items={visible(data.anticipated)}
	{watched}
	{watchlist}
/>
