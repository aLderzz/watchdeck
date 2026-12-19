<script lang="ts">
	import { resolve } from '$app/paths';
	import { untrack } from 'svelte';
	import AddToHomeScreen from '#lib/components/AddToHomeScreen.svelte';
	import WeekStrip from '#lib/components/calendar/WeekStrip.svelte';
	import ContinueTile from '#lib/components/home/ContinueTile.svelte';
	import TonightPick from '#lib/components/home/TonightPick.svelte';
	import UpNextHero from '#lib/components/home/UpNextHero.svelte';
	import PlayButton from '#lib/components/PlayButton.svelte';
	import PosterCard from '#lib/components/PosterCard.svelte';
	import RequestsLow from '#lib/components/RequestsLow.svelte';
	import ShelfBlock from '#lib/components/discover/ShelfBlock.svelte';
	import EditLayoutLink from '#lib/components/EditLayoutLink.svelte';
	import { homeOrder, type HomeExtras } from '#lib/home.ts';
	import type { ShelfViews } from '#lib/server/shelf-views.ts';
	import { defaultTitle, type ShelfConfig } from '#lib/shelves.ts';
	import type { PageProps } from './$types';

	/**
	 * Home (Phase 11, redesigned in 0.8.0): a "tonight" screen for the phone.
	 * Top to bottom: the one show to carry on with (Up next), the rest of what
	 * you're watching in one sideways row, a pick from your watchlist, films to
	 * start, and the week ahead with today highlighted.
	 *
	 * Up Next and the calendar come with the page. The extras (artwork, films,
	 * the pick, the week's count) stream in a moment later, so the page never
	 * waits for them.
	 *
	 * Customisable Home (0.10.0): that order is only the default. The layout
	 * (Edit Home) can move, rename or remove each section, and add shelves
	 * from Discover between them; those stream in like the extras.
	 */
	let { data }: PageProps = $props();

	const dateLine = new Date().toLocaleDateString('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	});

	const hasSection = (key: string) =>
		data.layout.some((s) => s.source.kind === 'home' && s.source.section === key);
	const continueShelf = $derived(
		data.layout.find((s) => s.source.kind === 'home' && s.source.section === 'continue')
	);

	// New episodes since you caught up first, then by when you last watched.
	const ordered = $derived(data.upNext.ok ? homeOrder(data.upNext.data) : []);
	// With the Up next card removed, its show leads the Continue row instead.
	const hero = $derived(hasSection('up-next') ? ordered[0] : undefined);
	const continueWith = $derived(
		ordered.slice(hero ? 1 : 0, (hero ? 1 : 0) + (continueShelf?.limit ?? 0))
	);
	/** "Nothing on the go" goes in the first of the two sections on Home. */
	const firstShowSection = $derived(
		data.layout.find(
			(s) =>
				s.source.kind === 'home' &&
				(s.source.section === 'up-next' || s.source.section === 'continue')
		)?.id
	);

	const heading = (s: ShelfConfig) => s.title ?? defaultTitle(s.source, s.media);

	// The streamed extras, once they arrive (null until then, or if they failed).
	let extras = $state<HomeExtras | null>(null);
	// The shelves added from Discover, likewise (0.10.0).
	let shelves = $state<ShelfViews | null>(null);
	let shelvesLoaded = $state(false);
	$effect(() => {
		let current = true;
		// A shelf just added in Edit Home isn't in the old answer: show its
		// loading outline until the new one arrives.
		const views = untrack(() => shelves?.views ?? []);
		if (data.layout.some((s) => s.source.kind !== 'home' && !views.some((v) => v.id === s.id))) {
			shelvesLoaded = false;
		}
		// Keep the old extras on screen while a refresh fetches new ones.
		void data.extras.then((x) => {
			if (current) extras = x;
		});
		void data.shelves.then((x) => {
			if (!current) return;
			shelves = x;
			shelvesLoaded = true;
		});
		return () => {
			current = false;
		};
	});
	const watched = $derived(new Set(shelves?.watched ?? []));
	const watchlist = $derived(new Set(shelves?.watchlist ?? []));

	const heroImage = $derived(
		hero ? (extras?.heroStill ?? extras?.backdrops[hero.tmdbId] ?? null) : null
	);

	function plural(n: number, word: string): string {
		return `${n} ${word}${n === 1 ? '' : 's'}`;
	}
	const weekLine = $derived.by(() => {
		const w = extras?.week;
		if (!w || w.episodes + w.films === 0) return null;
		return [
			w.episodes ? plural(w.episodes, 'episode') : null,
			w.films ? plural(w.films, 'film') : null
		]
			.filter(Boolean)
			.join(', ');
	});
</script>

<svelte:head>
	<title>Watchdeck</title>
</svelte:head>

<!-- A slim header: the screen is better spent on what to watch (0.8.0). -->
<header class="mb-3 flex items-baseline justify-between gap-3">
	<p class="text-sm text-zinc-400">{dateLine}</p>
	{#if weekLine}
		<p class="truncate text-xs text-zinc-400">
			This week: <span class="font-semibold text-zinc-100">{weekLine}</span>
		</p>
	{/if}
</header>

<AddToHomeScreen />

<!-- Below 200 MDBList requests left (0.9.7); the "Out of date" line covers 0. -->
{#if data.budget && data.budget.remaining > 0 && data.budget.remaining < 200 && !data.stale}
	<RequestsLow budget={data.budget} />
{/if}

{#snippet nothingOnTheGo()}
	<p class="mb-7 text-sm text-zinc-400">
		Nothing on the go. Find something on <a href={resolve('/discover')} class="underline">
			Discover
		</a>.
	</p>
{/snippet}

{#snippet upNextCard(s: ShelfConfig)}
	{#if !data.upNext.ok}
		<p class="mb-8 text-sm text-zinc-400">{data.upNext.message}</p>
	{:else if hero}
		<section class="mb-7" aria-label={heading(s)}>
			<UpNextHero item={hero} image={heroImage} />
		</section>
	{:else if firstShowSection === s.id}
		{@render nothingOnTheGo()}
	{/if}
{/snippet}

{#snippet continueRow(s: ShelfConfig)}
	{#if continueWith.length}
		<section class="mb-7">
			<div class="mb-2.5 flex items-baseline justify-between">
				<h2 class="text-lg font-semibold">{heading(s)}</h2>
				<a href={resolve('/up-next')} class="text-sm text-zinc-400 hover:text-white">
					All {ordered.length} →
				</a>
			</div>
			<div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
				{#each continueWith as item (item.tmdbId)}
					<ContinueTile {item} backdrop={extras?.backdrops[item.tmdbId] ?? null} />
				{/each}
			</div>
		</section>
	{:else if !data.upNext.ok && firstShowSection === s.id}
		<p class="mb-8 text-sm text-zinc-400">{data.upNext.message}</p>
	{:else if data.upNext.ok && !hero && firstShowSection === s.id}
		{@render nothingOnTheGo()}
	{/if}
{/snippet}

{#snippet tonight(s: ShelfConfig)}
	{#if extras?.picks.length}
		<section class="mb-7">
			<div class="mb-2.5 flex items-baseline justify-between">
				<h2 class="text-lg font-semibold">{heading(s)}</h2>
				<span class="text-xs text-zinc-400">From your watchlist</span>
			</div>
			<TonightPick picks={extras.picks} />
		</section>
	{/if}
{/snippet}

{#snippet startFilm(s: ShelfConfig)}
	{#if extras?.films.length}
		<section class="mb-7">
			<div class="mb-2.5 flex items-baseline justify-between">
				<h2 class="text-lg font-semibold">{heading(s)}</h2>
				<a href={resolve('/watchlist')} class="text-sm text-zinc-400 hover:text-white">
					Watchlist →
				</a>
			</div>
			<div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
				{#each extras.films as f (f.tmdbId)}
					<div class="w-28 shrink-0 sm:w-32">
						<PosterCard
							type="movie"
							id={f.tmdbId}
							title={f.title}
							year={f.year}
							posterPath={f.posterPath}
						/>
						<div class="mt-1 flex items-center gap-1.5">
							<PlayButton
								target={{ type: 'movie', tmdbId: f.tmdbId }}
								variant="small"
								what={f.title}
							/>
							{#if f.streamingOn}
								<span class="truncate text-[11px] text-zinc-400">{f.streamingOn}</span>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}
{/snippet}

{#snippet thisWeek(s: ShelfConfig)}
	<section class="mb-7">
		<div class="mb-2.5 flex items-baseline justify-between">
			<h2 class="text-lg font-semibold">{heading(s)}</h2>
			<a href={resolve('/calendar')} class="text-sm text-zinc-400 hover:text-white">Calendar →</a>
		</div>
		{#if data.week.ok}
			<WeekStrip events={data.week.data} today={data.today} />
		{:else}
			<p class="text-sm text-zinc-400">{data.week.message}</p>
		{/if}
	</section>
{/snippet}

{#snippet shelf(s: ShelfConfig)}
	{@const view = shelves?.views.find((v) => v.id === s.id)}
	{#if view}
		<ShelfBlock s={view} {watched} {watchlist} />
	{:else if !shelvesLoaded}
		<!-- Loading outline: the shelf's name and a row of empty posters. -->
		<section class="mb-8" aria-busy="true">
			<h2 class="mb-2.5 truncate text-lg font-semibold">{heading(s)}</h2>
			<div class="-mx-4 flex gap-3 overflow-hidden px-4">
				{#each [0, 1, 2, 3, 4] as n (n)}
					<div
						class="aspect-[2/3] w-28 shrink-0 animate-pulse rounded-md bg-zinc-900 sm:w-32"
					></div>
				{/each}
			</div>
		</section>
	{/if}
{/snippet}

{#each data.layout as s (s.id)}
	{#if s.source.kind === 'home'}
		{#if s.source.section === 'up-next'}
			{@render upNextCard(s)}
		{:else if s.source.section === 'continue'}
			{@render continueRow(s)}
		{:else if s.source.section === 'tonight'}
			{@render tonight(s)}
		{:else if s.source.section === 'films'}
			{@render startFilm(s)}
		{:else}
			{@render thisWeek(s)}
		{/if}
	{:else}
		{@render shelf(s)}
	{/if}
{:else}
	<p class="mb-7 text-sm text-zinc-400">Nothing on Home yet. Add something below.</p>
{/each}

<EditLayoutLink page="home" />
