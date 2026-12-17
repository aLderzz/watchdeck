<script lang="ts">
	import { resolve } from '$app/paths';
	import Agenda from '#lib/components/calendar/Agenda.svelte';
	import MonthGrid from '#lib/components/calendar/MonthGrid.svelte';
	import Chip from '#lib/components/Chip.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { matchesFilter, monthLabel, shiftMonth, type CalendarFilter } from '#lib/calendar.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Phones always get the agenda; from tablet width up, the month grid unless you pick Agenda. */
	let view = $state<'agenda' | 'month'>('month');
	let filter = $state<CalendarFilter>('all');
	let watchlistOnly = $state(false);
	let premieresOnly = $state(false);

	const events = $derived(
		data.events.ok
			? data.events.data.filter((e) => matchesFilter(e, filter, watchlistOnly, premieresOnly))
			: []
	);
	const monthEvents = $derived(events.filter((e) => e.date.startsWith(data.month)));

	const monthHref = (month: string) => `${resolve('/calendar')}?month=${month}`;
	const isCurrentMonth = $derived(data.today.startsWith(data.month));

	const filters = [
		{ key: 'all', label: 'All' },
		{ key: 'episodes', label: 'Episodes' },
		{ key: 'films', label: 'Films' }
	] as const;
</script>

<svelte:head>
	<title>Calendar · Watchdeck</title>
</svelte:head>

<PageHeader
	title="Calendar"
	subtitle="New episodes, premieres and digital releases for your watchlist and the shows you watch."
/>

<!-- Month navigation (plus the view toggle on wider screens) -->
<!-- eslint-disable svelte/no-navigation-without-resolve -- paths are resolve()d in monthHref; only the query is added -->
<div class="mb-3 flex items-center gap-1">
	<a
		href={monthHref(shiftMonth(data.month, -1))}
		class="flex h-9 w-9 items-center justify-center rounded-full text-xl hover:bg-zinc-900"
		aria-label="Previous month"
	>
		‹
	</a>
	<h2 class="min-w-36 text-center text-lg font-semibold">{monthLabel(data.month)}</h2>
	<a
		href={monthHref(shiftMonth(data.month, 1))}
		class="flex h-9 w-9 items-center justify-center rounded-full text-xl hover:bg-zinc-900"
		aria-label="Next month"
	>
		›
	</a>
	{#if !isCurrentMonth}
		<a
			href={monthHref(data.today.slice(0, 7))}
			class="ml-1 rounded-full px-3 py-1 text-sm ring-1 ring-zinc-700 hover:bg-zinc-900"
		>
			Today
		</a>
	{/if}
	<div class="ml-auto hidden gap-1 rounded-md bg-zinc-900 p-1 text-sm md:flex">
		{#each [['month', 'Month'], ['agenda', 'Agenda']] as const as [key, label] (key)}
			<button
				type="button"
				onclick={() => (view = key)}
				class="rounded px-3 py-1 {view === key
					? 'bg-zinc-700 text-white'
					: 'text-zinc-400 hover:text-white'}"
			>
				{label}
			</button>
		{/each}
	</div>
</div>
<!-- eslint-enable svelte/no-navigation-without-resolve -->

<!-- Filters: one swipeable row of chips -->
<div class="-mx-4 mb-5 flex [scrollbar-width:none] items-center gap-2 overflow-x-auto px-4 pb-1">
	{#each filters as f (f.key)}
		<Chip pressed={filter === f.key} onclick={() => (filter = f.key)}>{f.label}</Chip>
	{/each}
	<span class="mx-1 h-5 w-px shrink-0 bg-zinc-700" aria-hidden="true"></span>
	<Chip pressed={premieresOnly} onclick={() => (premieresOnly = !premieresOnly)}>Premieres</Chip>
	<Chip pressed={watchlistOnly} onclick={() => (watchlistOnly = !watchlistOnly)}>
		Watchlist only
	</Chip>
</div>

{#if !data.events.ok}
	<p class="rounded-md border border-red-900 bg-red-950/40 p-4 text-sm">{data.events.message}</p>
{:else}
	<div class={view === 'agenda' ? '' : 'md:hidden'}>
		<Agenda events={monthEvents} today={isCurrentMonth ? data.today : `${data.month}-01`} />
	</div>
	<div class={view === 'agenda' ? 'hidden' : 'hidden md:block'}>
		<MonthGrid {events} month={data.month} today={data.today} />
	</div>
{/if}
