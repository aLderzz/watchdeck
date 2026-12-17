<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AddToHomeScreen from '#lib/components/AddToHomeScreen.svelte';
	import WeekStrip from '#lib/components/calendar/WeekStrip.svelte';
	import ContinueTile from '#lib/components/home/ContinueTile.svelte';
	import TonightPick from '#lib/components/home/TonightPick.svelte';
	import UpNextHero from '#lib/components/home/UpNextHero.svelte';
	import PlayButton from '#lib/components/PlayButton.svelte';
	import PosterCard from '#lib/components/PosterCard.svelte';
	import { CONTINUE_COUNT, homeOrder, type HomeExtras } from '#lib/home.ts';
	import type { KodiSummary } from '#lib/kodi.ts';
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
	 */
	let { data }: PageProps = $props();

	const hasKodi = $derived(!!(page.data.kodi as KodiSummary | null)?.devices.length);

	const dateLine = new Date().toLocaleDateString('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	});

	// New episodes since you caught up first, then by when you last watched.
	const ordered = $derived(data.upNext.ok ? homeOrder(data.upNext.data) : []);
	const hero = $derived(ordered[0]);
	const continueWith = $derived(ordered.slice(1, CONTINUE_COUNT + 1));

	// The streamed extras, once they arrive (null until then, or if they failed).
	let extras = $state<HomeExtras | null>(null);
	$effect(() => {
		let current = true;
		// Keep the old extras on screen while a refresh fetches new ones.
		void data.extras.then((x) => {
			if (current) extras = x;
		});
		return () => {
			current = false;
		};
	});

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

{#if !data.upNext.ok}
	<p class="mb-8 text-sm text-zinc-400">{data.upNext.message}</p>
{:else if hero}
	<section class="mb-7">
		<UpNextHero item={hero} image={heroImage} {hasKodi} />
		{#if !hasKodi}
			<p class="mt-2 text-xs text-zinc-500">
				Add your Kodi box in <a href={resolve('/settings')} class="underline">Settings</a> to play from
				here.
			</p>
		{/if}
	</section>
{/if}

{#if continueWith.length}
	<section class="mb-7">
		<div class="mb-2.5 flex items-baseline justify-between">
			<h2 class="text-lg font-semibold">Continue watching</h2>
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
{:else if data.upNext.ok && !hero}
	<p class="mb-7 text-sm text-zinc-400">
		Nothing on the go. Find something on <a href={resolve('/discover')} class="underline">
			Discover
		</a>.
	</p>
{/if}

{#if extras?.picks.length}
	<section class="mb-7">
		<div class="mb-2.5 flex items-baseline justify-between">
			<h2 class="text-lg font-semibold">Pick for tonight</h2>
			<span class="text-xs text-zinc-400">From your watchlist</span>
		</div>
		<TonightPick picks={extras.picks} {hasKodi} />
	</section>
{/if}

{#if extras?.films.length}
	<section class="mb-7">
		<div class="mb-2.5 flex items-baseline justify-between">
			<h2 class="text-lg font-semibold">Start a film</h2>
			<a href={resolve('/watchlist')} class="text-sm text-zinc-400 hover:text-white">Watchlist →</a>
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

<section class="mb-4">
	<div class="mb-2.5 flex items-baseline justify-between">
		<h2 class="text-lg font-semibold">This week</h2>
		<a href={resolve('/calendar')} class="text-sm text-zinc-400 hover:text-white">Calendar →</a>
	</div>
	{#if data.week.ok}
		<WeekStrip events={data.week.data} today={data.today} />
	{:else}
		<p class="text-sm text-zinc-400">{data.week.message}</p>
	{/if}
</section>
