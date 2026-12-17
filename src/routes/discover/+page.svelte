<script lang="ts">
	import { resolve } from '$app/paths';
	import Hero from '#lib/components/discover/Hero.svelte';
	import Shelf from '#lib/components/discover/Shelf.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { LibraryItem } from '#lib/library.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/**
	 * The switches inside a shelf (films or shows, which service), remembered
	 * per shelf in this browser. The shelves themselves are saved on the box
	 * (Edit shelves, 0.6.0).
	 */
	const SWITCH_KEY = 'watchdeck:discover:switches';
	type Kind = 'movies' | 'shows';
	type Switch = { kind?: Kind; service?: string };
	let switches = $state<Record<string, Switch>>({});

	$effect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(SWITCH_KEY) ?? 'null') as Record<
				string,
				Switch
			> | null;
			if (saved && typeof saved === 'object') switches = saved;
			else {
				// Before 0.6.0 these lived under another key, for the three chart rows.
				const old = JSON.parse(localStorage.getItem('watchdeck:discover:chart') ?? '{}') as {
					service?: string;
					kinds?: Record<string, Kind>;
				};
				switches = {
					top10: { kind: old.kinds?.top10, service: old.service },
					trending: { kind: old.kinds?.trending },
					mostWatched: { kind: old.kinds?.mostWatched }
				};
			}
		} catch {
			// Ignore a corrupt saved value; the defaults stand.
		}
	});

	function setSwitch(id: string, change: Switch) {
		switches[id] = { ...switches[id], ...change };
		localStorage.setItem(SWITCH_KEY, JSON.stringify(switches));
	}

	const watched = $derived(new Set(data.watched));
	const watchlist = $derived(new Set(data.watchlist));
	const k = (i: LibraryItem) => `${i.type}-${i.tmdbId}`;

	type View = (typeof data.shelves)[number];

	/** Films or shows on a chart shelf: fixed by the shelf's options, or the switch. */
	const kindOf = (s: View): Kind =>
		s.media === 'movie'
			? 'movies'
			: s.media === 'show'
				? 'shows'
				: (switches[s.id]?.kind ?? 'shows');

	/** The streaming charts on a services shelf (a helper so the type narrows inside snippets). */
	const chartsOf = (s: View) => (s.kind === 'services' ? s.charts : []);

	function shown(s: View, items: LibraryItem[]) {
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

<svelte:head>
	<title>Discover · Watchdeck</title>
</svelte:head>

<Hero items={data.hero} />

<PageHeader title="Discover" subtitle="Picks for you, the charts, and what's coming." />

{#snippet kindToggle(s: View)}
	{#if s.media === 'both'}
		<div class="flex shrink-0 gap-1 rounded-md bg-zinc-900 p-1 text-xs">
			{#each [['shows', 'Shows'], ['movies', 'Films']] as const as [kind, label] (kind)}
				<button
					type="button"
					onclick={() => setSwitch(s.id, { kind })}
					class="rounded px-2 py-0.5 {kindOf(s) === kind
						? 'bg-zinc-700 text-white'
						: 'text-zinc-400 hover:text-white'}"
				>
					{label}
				</button>
			{/each}
		</div>
	{/if}
{/snippet}

{#snippet failed(s: View)}
	<section class="mb-8">
		<h2 class="truncate text-lg font-semibold">{s.title}</h2>
		<p class="text-xs text-red-400">Couldn't load this shelf: {s.error}</p>
	</section>
{/snippet}

{#each data.shelves as s (s.id)}
	{#if s.error}
		{@render failed(s)}
	{:else if s.kind === 'items'}
		<Shelf
			title={s.title}
			subtitle={s.subtitle}
			items={shown(s, s.items)}
			ranked={s.ranked}
			{watched}
			{watchlist}
		/>
	{:else if s.kind === 'pair'}
		<Shelf
			title={s.title}
			subtitle={s.subtitle}
			items={shown(s, kindOf(s) === 'movies' ? s.movies : s.shows)}
			ranked={s.ranked}
			{watched}
			{watchlist}
		>
			{#snippet actions()}
				{@render kindToggle(s)}
			{/snippet}
		</Shelf>
	{:else}
		<!-- Fall back to the first service if the saved one has no chart today. -->
		{@const charts = chartsOf(s)}
		{@const chart = charts.find((c) => c.code === switches[s.id]?.service) ?? charts[0]}
		{#if chart}
			<Shelf
				title={s.named
					? s.title
					: chart.kind === 'top10'
						? `Top 10 on ${chart.name}`
						: `Popular on ${chart.name}`}
				subtitle={chart.kind === 'top10' ? 'This week in the UK' : 'Most popular right now'}
				items={shown(s, kindOf(s) === 'movies' ? chart.movies : chart.shows)}
				ranked
				{watched}
				{watchlist}
			>
				{#snippet actions()}
					{@render kindToggle(s)}
				{/snippet}
				{#snippet controls()}
					<div class="-mx-4 mb-3 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 text-sm">
						{#each chartsOf(s) as c (c.code)}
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
	{/if}
{:else}
	<p class="mb-8 text-sm text-zinc-400">No shelves yet. Add some below.</p>
{/each}

<div class="mb-4 flex justify-center">
	<a
		href={resolve('/discover/edit')}
		class="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-zinc-300 ring-1 ring-zinc-700 hover:text-white hover:ring-zinc-500"
	>
		<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2">
			<path d="M4 6h16M4 12h10M4 18h7" stroke-linecap="round" /><path
				d="M17 15l2 2 4-4"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		Edit shelves
	</a>
</div>
