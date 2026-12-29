<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import AddToHomeScreen from '#lib/components/AddToHomeScreen.svelte';
	import Backdrop from '#lib/components/Backdrop.svelte';
	import ComingUp from '#lib/components/home/ComingUp.svelte';
	import WeekStrip from '#lib/components/calendar/WeekStrip.svelte';
	import ContinueTile from '#lib/components/home/ContinueTile.svelte';
	import TonightPick from '#lib/components/home/TonightPick.svelte';
	import UpNextHero from '#lib/components/home/UpNextHero.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import PosterCard from '#lib/components/PosterCard.svelte';
	import RequestsLow from '#lib/components/RequestsLow.svelte';
	import ShelfBlock from '#lib/components/discover/ShelfBlock.svelte';
	import EditLayoutLink from '#lib/components/EditLayoutLink.svelte';
	import { homeOrder, type HomeExtras } from '#lib/home.ts';
	import type { ShelfViews } from '#lib/server/shelf-views.ts';
	import { defaultTitle, type HomeSection, type ShelfConfig } from '#lib/shelves.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { isListed } from '#lib/watchlist.svelte.ts';
	import type { PageProps } from './$types';

	/**
	 * Home (Phase 11, redesigned in 0.8.0 and for the black glass look): a
	 * "tonight" screen for the phone. Top to bottom: the one show to carry on
	 * with (Up next), the rest of what you're watching in one sideways row,
	 * what's coming up, your watchlist, and what's trending.
	 *
	 * Up Next and the calendar come with the page. The extras (artwork, your
	 * watchlist's titles…) stream in a moment later, so the page never waits
	 * for them.
	 *
	 * Customisable Home (0.10.0): that order is only the default. The layout
	 * (Edit Home) can move, rename or remove each section, and add shelves
	 * from Discover between them; those stream in like the extras.
	 */
	let { data }: PageProps = $props();

	const section = (key: HomeSection) =>
		data.layout.find((s) => s.source.kind === 'home' && s.source.section === key);
	const continueShelf = $derived(section('continue'));

	// New episodes since you caught up first, then by when you last watched.
	const ordered = $derived(data.upNext.ok ? homeOrder(data.upNext.data) : []);
	// With the Up next card removed, its show leads the Continue row instead.
	const hero = $derived(section('up-next') ? ordered[0] : undefined);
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
	const service = $derived((page.data.user as { service?: string } | null)?.service ?? '');

	// The streamed extras, once they arrive (null until then, or if they failed).
	let extras = $state<HomeExtras | null>(null);
	let extrasLoaded = $state(false);
	// The shelves added from Discover, likewise (0.10.0).
	let shelves = $state<ShelfViews | null>(null);
	let shelvesLoaded = $state(false);
	// Trending too, so a refresh doesn't blank the row or lose your place in it.
	let trendingRow = $state<Awaited<PageProps['data']['trending']>>(null);
	let trendingLoaded = $state(false);
	/** Minus what you've just taken off (the hold-down menu): the extras only change on the next load. */
	const toWatch = $derived(
		(extras?.toWatch ?? []).filter((t) => isListed(t.type, t.tmdbId) !== false)
	);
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
			if (!current) return;
			extras = x;
			extrasLoaded = true;
		});
		void data.shelves.then((x) => {
			if (!current) return;
			shelves = x;
			shelvesLoaded = true;
		});
		void data.trending.then((x) => {
			if (!current) return;
			trendingRow = x;
			trendingLoaded = true;
		});
		return () => {
			current = false;
		};
	});
	const watched = $derived(new Set(shelves?.watched ?? []));
	const watchlist = $derived(new Set(shelves?.watchlist ?? []));

	/** The Up next show's picture, which is also the blurred one behind the page. */
	const heroImage = $derived(
		hero ? tmdbImage(extras?.heroStill ?? extras?.backdrops[hero.tmdbId] ?? null, 'w780') : null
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

	/** A sideways row that runs to the panel's edges. */
	const row = '-mx-3.5 flex [scrollbar-width:none] gap-3 overflow-x-auto px-3.5';
	const more = 'flex min-h-11 shrink-0 items-center text-[15px] text-ink-soft hover:text-ink -my-3';
</script>

<svelte:head>
	<title>Watchdeck</title>
</svelte:head>

<h1 class="sr-only">Home</h1>
<Backdrop src={heroImage} />

{#snippet emptyPosters(name: string)}
	<!-- Loading outline: the section's name and a row of empty posters. -->
	<Panel title={name}>
		<div class="{row} overflow-hidden" aria-busy="true">
			{#each [0, 1, 2, 3] as n (n)}
				<div class="mb-7 aspect-[2/3] w-[116px] shrink-0 rounded-pic bg-raised sm:w-36"></div>
			{/each}
		</div>
	</Panel>
{/snippet}

{#snippet nothingOnTheGo()}
	<p class="mb-3 glass px-3.5 py-4 text-base text-ink-soft">
		Nothing on the go. Find something on
		<a href={resolve('/discover')} class="text-ink underline">Discover</a>.
	</p>
{/snippet}

{#snippet problem(name: string, message: string)}
	<Panel title={name}><p class="text-base" role="alert">{message}</p></Panel>
{/snippet}

{#snippet upNextCard(s: ShelfConfig)}
	{#if !data.upNext.ok}
		{@render problem(heading(s), data.upNext.message)}
	{:else if hero}
		<section class="mb-3" aria-label={heading(s)}>
			<UpNextHero item={hero} src={heroImage} />
		</section>
	{:else if firstShowSection === s.id}
		{@render nothingOnTheGo()}
	{/if}
{/snippet}

{#snippet comingUp(s: ShelfConfig)}
	{#if data.comingUp.ok && data.week.ok}
		<Panel title={heading(s)} class="!pb-2">
			<ComingUp
				events={data.comingUp.data}
				week={data.week.data}
				today={data.today}
				wide={extras?.wide ?? {}}
			/>
		</Panel>
	{:else if !data.comingUp.ok}
		{@render problem(heading(s), data.comingUp.message)}
	{/if}
{/snippet}

{#snippet yourWatchlist(s: ShelfConfig)}
	{#if extras?.toWatch}
		<Panel title={heading(s)}>
			{#snippet actions()}
				<a href={resolve('/watchlist')} class={more}>All</a>
			{/snippet}
			{#if toWatch.length}
				<div class={row}>
					{#each toWatch as t (`${t.type}-${t.tmdbId}`)}
						<div class="w-[116px] shrink-0 sm:w-36">
							<PosterCard
								type={t.type}
								id={t.tmdbId}
								title={t.title}
								year={t.year}
								posterPath={t.posterPath}
								note={t.streamingOn}
								play
							/>
						</div>
					{/each}
				</div>
			{:else}
				<p class="text-base text-ink-soft">
					{extras.watchlistEmpty
						? 'Nothing here yet. Tap + on any poster to add it.'
						: 'Nothing on your watchlist is out yet.'}
				</p>
			{/if}
		</Panel>
	{:else if !extrasLoaded}
		{@render emptyPosters(heading(s))}
	{:else}
		{@render problem(heading(s), "Couldn't load your watchlist. Pull down to try again.")}
	{/if}
{/snippet}

{#snippet trending(s: ShelfConfig)}
	{@const name = s.title ?? `Trending on ${service}`}
	<!-- The titles arrive a moment after the page. -->
	{#if !trendingLoaded}
		{@render emptyPosters(name)}
	{:else if trendingRow?.ok}
		<Panel title={name}>
			<div class={row}>
				{#each trendingRow.data as t (`${t.type}-${t.tmdbId}`)}
					<div class="w-[116px] shrink-0 sm:w-36">
						<PosterCard
							type={t.type}
							id={t.tmdbId}
							title={t.title}
							year={t.year}
							posterPath={t.posterPath}
						/>
					</div>
				{/each}
			</div>
		</Panel>
	{:else if trendingRow}
		{@render problem(name, trendingRow.message)}
	{/if}
{/snippet}

{#snippet continueRow(s: ShelfConfig)}
	{#if continueWith.length}
		<Panel title={heading(s)}>
			{#snippet actions()}
				<a href={resolve('/up-next')} class={more}>All {ordered.length}</a>
			{/snippet}
			<div class={row}>
				{#each continueWith as item (item.tmdbId)}
					<ContinueTile {item} backdrop={extras?.backdrops[item.tmdbId] ?? null} />
				{/each}
			</div>
		</Panel>
	{:else if !data.upNext.ok && firstShowSection === s.id}
		{@render problem(heading(s), data.upNext.message)}
	{:else if data.upNext.ok && !hero && firstShowSection === s.id}
		{@render nothingOnTheGo()}
	{/if}
{/snippet}

{#snippet tonight(s: ShelfConfig)}
	{#if extras?.picks.length}
		<Panel title={heading(s)}>
			{#snippet actions()}
				<span class="shrink-0 text-sm text-ink-soft">From your watchlist</span>
			{/snippet}
			<TonightPick picks={extras.picks} />
		</Panel>
	{/if}
{/snippet}

{#snippet startFilm(s: ShelfConfig)}
	{#if extras?.films.length}
		<Panel title={heading(s)}>
			{#snippet actions()}
				<a href={resolve('/watchlist')} class={more}>Watchlist</a>
			{/snippet}
			<div class={row}>
				{#each extras.films as f (f.tmdbId)}
					<div class="w-[116px] shrink-0 sm:w-36">
						<PosterCard
							type="movie"
							id={f.tmdbId}
							title={f.title}
							year={f.year}
							posterPath={f.posterPath}
							note={f.streamingOn}
							play
						/>
					</div>
				{/each}
			</div>
		</Panel>
	{/if}
{/snippet}

{#snippet thisWeek(s: ShelfConfig)}
	{#if data.week.ok}
		<Panel title={heading(s)}>
			{#snippet actions()}
				<a href={resolve('/calendar')} class={more}>Calendar</a>
			{/snippet}
			{#if weekLine}<p class="-mt-2 mb-2.5 text-sm text-ink-soft">Watched {weekLine}</p>{/if}
			<WeekStrip events={data.week.data} today={data.today} />
		</Panel>
	{:else}
		{@render problem(heading(s), data.week.message)}
	{/if}
{/snippet}

{#snippet shelf(s: ShelfConfig)}
	{@const view = shelves?.views.find((v) => v.id === s.id)}
	{#if view}
		<ShelfBlock s={view} {watched} {watchlist} />
	{:else if !shelvesLoaded}
		{@render emptyPosters(heading(s))}
	{/if}
{/snippet}

{#snippet notices()}
	<AddToHomeScreen />
	<!-- Below 200 MDBList requests left (0.9.7); the "Out of date" line covers 0. -->
	{#if data.budget && data.budget.remaining > 0 && data.budget.remaining < 200 && !data.stale}
		<RequestsLow budget={data.budget} />
	{/if}
{/snippet}

{#each data.layout as s, i (s.id)}
	{#if s.source.kind === 'home'}
		{#if s.source.section === 'up-next'}
			{@render upNextCard(s)}
		{:else if s.source.section === 'coming-up'}
			{@render comingUp(s)}
		{:else if s.source.section === 'watchlist'}
			{@render yourWatchlist(s)}
		{:else if s.source.section === 'trending'}
			{@render trending(s)}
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
	<!-- Under the first section, so they don't push the big picture down. -->
	{#if i === 0}{@render notices()}{/if}
{:else}
	<p class="mb-3 glass px-3.5 py-4 text-base text-ink-soft">
		Nothing on Home yet. Add something below.
	</p>
	{@render notices()}
{/each}

<EditLayoutLink page="home" />
