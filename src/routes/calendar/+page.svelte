<script lang="ts">
	import { resolve } from '$app/paths';
	import Backdrop from '#lib/components/Backdrop.svelte';
	import EventRow from '#lib/components/calendar/EventRow.svelte';
	import MonthGrid from '#lib/components/calendar/MonthGrid.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Panel from '#lib/components/Panel.svelte';
	import { matchesFilter, monthLabel, shiftMonth, type CalendarFilter } from '#lib/calendar.ts';
	import { friendlyDate } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import type { PageProps } from './$types';

	/**
	 * The month in posters, then the list (black glass look). Tapping a day shows
	 * only that day in the list; tapping it again, or the link, shows them all.
	 */
	let { data }: PageProps = $props();

	let filter = $state<CalendarFilter>('all');
	let watchlistOnly = $state(false);
	let premieresOnly = $state(false);
	/** Cleared when another month loads. */
	let chosen = $derived.by<string | null>(() => (void data.month, null));
	let showPast = $state(false);
	const choose = (day: string | null) => {
		chosen = day;
	};

	const events = $derived(
		data.events.ok
			? data.events.data.filter((e) => matchesFilter(e, filter, watchlistOnly, premieresOnly))
			: []
	);
	const monthEvents = $derived(events.filter((e) => e.date.startsWith(data.month)));
	const isCurrentMonth = $derived(data.today.startsWith(data.month));
	// In this month's list, the days gone by are folded away.
	const past = $derived(isCurrentMonth ? monthEvents.filter((e) => e.date < data.today) : []);
	const rows = $derived(
		chosen
			? events.filter((e) => e.date === chosen)
			: showPast
				? monthEvents
				: monthEvents.slice(past.length)
	);

	const monthHref = (month: string) => `${resolve('/calendar')}?month=${month}`;
	/** Behind the page: the next thing coming up. */
	const artwork = $derived(
		(monthEvents.find((e) => e.date >= data.today && e.posterPath) ?? monthEvents[0])?.posterPath ??
			null
	);

	const filters = [
		{ key: 'all', label: 'All' },
		{ key: 'episodes', label: 'Episodes' },
		{ key: 'films', label: 'Films' }
	] as const;
	const arrow = 'flex h-11 w-11 items-center justify-center rounded-pic hover:bg-raised';
	const textLink = 'min-h-11 text-[15px] font-semibold text-selected-ink';
</script>

<svelte:head>
	<title>Calendar · Watchdeck</title>
</svelte:head>

<Backdrop src={tmdbImage(artwork, 'w185')} />

<PageHeader
	title="Calendar"
	subtitle="New episodes, premieres and digital releases for your watchlist and the shows you watch."
/>

{#snippet chevron(d: string)}
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		class="h-6 w-6 fill-none stroke-current stroke-2"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path {d} />
	</svg>
{/snippet}

<Panel>
	<!-- eslint-disable svelte/no-navigation-without-resolve -- paths are resolve()d in monthHref; only the query is added -->
	<div class="-mt-2 mb-1 flex items-center">
		<a
			href={monthHref(shiftMonth(data.month, -1))}
			class="{arrow} -ml-2.5"
			aria-label="Previous month"
		>
			{@render chevron('M15 5l-7 7 7 7')}
		</a>
		<h2 class="flex-1 text-center text-xl">{monthLabel(data.month)}</h2>
		{#if !isCurrentMonth}
			<a href={monthHref(data.today.slice(0, 7))} class="{textLink} flex items-center px-2">
				Today
			</a>
		{/if}
		<a href={monthHref(shiftMonth(data.month, 1))} class="{arrow} -mr-2.5" aria-label="Next month">
			{@render chevron('M9 5l7 7-7 7')}
		</a>
	</div>
	<!-- eslint-enable svelte/no-navigation-without-resolve -->

	{#if data.events.ok}
		<MonthGrid {events} month={data.month} today={data.today} {chosen} {choose} />
	{:else}
		<p class="text-base" role="alert">{data.events.message}</p>
	{/if}

	<!-- Filters: one swipeable row of chips -->
	<div
		class="-mx-3.5 mt-3.5 flex [scrollbar-width:none] items-center gap-2 overflow-x-auto px-3.5 py-0.5"
	>
		{#each filters as f (f.key)}
			<Chip pressed={filter === f.key} onclick={() => (filter = f.key)}>{f.label}</Chip>
		{/each}
		<span class="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true"></span>
		<Chip pressed={premieresOnly} onclick={() => (premieresOnly = !premieresOnly)}>Premieres</Chip>
		<Chip pressed={watchlistOnly} onclick={() => (watchlistOnly = !watchlistOnly)}>
			Watchlist only
		</Chip>
	</div>
</Panel>

{#if data.events.ok}
	<Panel
		title={chosen
			? friendlyDate(chosen)
			: data.month < data.today.slice(0, 7)
				? monthLabel(data.month)
				: 'Coming up'}
		class="!pb-1"
	>
		{#snippet actions()}
			{#if chosen}
				<button type="button" onclick={() => (chosen = null)} class="{textLink} shrink-0">
					Show every day
				</button>
			{:else if past.length}
				<button type="button" onclick={() => (showPast = !showPast)} class="{textLink} shrink-0">
					{showPast ? 'Hide' : 'Show'} earlier ({past.length})
				</button>
			{/if}
		{/snippet}
		<div aria-live="polite">
			{#each rows as e (e.id)}
				<EventRow event={e} today={data.today} full />
			{:else}
				<p class="border-t border-line py-3.5 text-base text-ink-soft">
					{chosen ? 'Nothing you follow is on that day.' : 'Nothing scheduled.'}
				</p>
			{/each}
		</div>
	</Panel>
{/if}
