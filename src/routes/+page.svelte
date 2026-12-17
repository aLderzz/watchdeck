<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import AddToHomeScreen from '#lib/components/AddToHomeScreen.svelte';
	import WeekStrip from '#lib/components/calendar/WeekStrip.svelte';
	import ContinueCard from '#lib/components/ContinueCard.svelte';
	import SoonStrip from '#lib/components/SoonStrip.svelte';
	import type { KodiSummary } from '#lib/kodi.ts';
	import { freshness, hasAired } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { PageProps } from './$types';

	/**
	 * Home (Phase 11): a "tonight" screen for the phone. What to carry on
	 * with (with Play buttons), what's out today, the week ahead, and what you
	 * recently added.
	 */
	let { data }: PageProps = $props();

	const hasKodi = $derived(!!(page.data.kodi as KodiSummary | null)?.devices.length);

	function greeting(): string {
		const h = new Date().getHours();
		return h < 5
			? 'Late night'
			: h < 12
				? 'Good morning'
				: h < 18
					? 'Good afternoon'
					: 'Good evening';
	}
	const dateLine = new Date().toLocaleDateString('en-GB', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	});

	// New for you: caught up, then a new season or episode aired lately (newest first).
	// Continue watching: everything else you're partway through.
	// Shows whose next episode hasn't aired yet are left out: you're caught up on them.
	const upNext = $derived(data.upNext.ok ? data.upNext.data.filter((i) => hasAired(i)) : []);
	const newForYou = $derived(
		upNext
			.filter((i) => freshness(i))
			.toSorted((a, b) => (b.airDate ?? '').localeCompare(a.airDate ?? ''))
			.slice(0, 6)
	);
	const continueWith = $derived(upNext.filter((i) => !freshness(i)).slice(0, 3));
	const outToday = $derived(
		data.week.ok ? data.week.data.filter((e) => e.date === data.today) : []
	);

	const link = (type: 'movie' | 'show', id: number) =>
		type === 'movie'
			? resolve('/movie/[id]', { id: String(id) })
			: resolve('/show/[id]', { id: String(id) });
</script>

<svelte:head>
	<title>Watchdeck</title>
</svelte:head>

<header class="mb-6">
	<h1 class="text-2xl font-bold">{greeting()}</h1>
	<p class="text-sm text-zinc-400">{dateLine}</p>
</header>

<AddToHomeScreen />

{#if newForYou.length}
	<section class="mb-8">
		<h2 class="mb-3 text-lg font-semibold">New for you</h2>
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each newForYou as item (item.tmdbId)}
				<ContinueCard {item} />
			{/each}
		</div>
	</section>
{/if}

<section class="mb-8">
	<div class="mb-3 flex items-baseline justify-between">
		<h2 class="text-lg font-semibold">Continue watching</h2>
		<a href={resolve('/up-next')} class="text-sm text-zinc-400 hover:text-white">All →</a>
	</div>
	{#if !data.upNext.ok}
		<p class="text-sm text-zinc-400">{data.upNext.message}</p>
	{:else if continueWith.length === 0}
		<p class="text-sm text-zinc-400">Nothing else on the go.</p>
	{:else}
		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each continueWith as item (item.tmdbId)}
				<ContinueCard {item} />
			{/each}
		</div>
		{#if !hasKodi}
			<p class="mt-2 text-xs text-zinc-500">
				Add your Kodi box in <a href={resolve('/settings')} class="underline">Settings</a> to play from
				here.
			</p>
		{/if}
	{/if}
</section>

{#if outToday.length}
	<section class="mb-8">
		<h2 class="mb-3 text-lg font-semibold">Out today</h2>
		<div class="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
			{#each outToday as e (e.id)}
				{@const poster = tmdbImage(e.posterPath, 'w185')}
				<a href={link(e.type, e.tmdbId)} class="w-28 shrink-0">
					<div class="aspect-[2/3] overflow-hidden rounded-md bg-zinc-800 ring-1 ring-zinc-800">
						{#if poster}<img
								src={poster}
								alt=""
								loading="lazy"
								class="h-full w-full object-cover"
							/>{/if}
					</div>
					<p class="mt-1.5 truncate text-sm font-medium">{e.title}</p>
					<p class="truncate text-xs text-zinc-400">
						{e.code ?? e.detail ?? (e.type === 'movie' ? 'Film' : '')}{e.tag ? ` · ${e.tag}` : ''}
					</p>
				</a>
			{/each}
		</div>
	</section>
{/if}

<section class="mb-8">
	<div class="mb-3 flex items-baseline justify-between">
		<h2 class="text-lg font-semibold">This week</h2>
		<a href={resolve('/calendar')} class="text-sm text-zinc-400 hover:text-white">Calendar →</a>
	</div>
	{#if data.week.ok}
		<WeekStrip events={data.week.data} today={data.today} />
	{:else}
		<p class="text-sm text-zinc-400">{data.week.message}</p>
	{/if}
</section>

{#if data.watchlistError}
	<p class="text-sm text-zinc-400">Watchlist unavailable: {data.watchlistError}</p>
{:else if data.recent.length}
	<section>
		<div class="mb-3 flex items-baseline justify-between">
			<h2 class="text-lg font-semibold">Recently added to your watchlist</h2>
			<a href={resolve('/watchlist')} class="text-sm text-zinc-400 hover:text-white">All →</a>
		</div>
		<SoonStrip items={data.recent} />
	</section>
{/if}
