<script lang="ts">
	import { byDay, type CalendarEvent } from '#lib/calendar.ts';
	import { friendlyDate } from '#lib/library.ts';
	import EventRow from './EventRow.svelte';

	type Props = { events: CalendarEvent[]; today: string };

	let { events, today }: Props = $props();

	let showPast = $state(false);

	const days = $derived([...byDay(events)]);
	const past = $derived(days.filter(([day]) => day < today));
	const upcoming = $derived(days.filter(([day]) => day >= today));
</script>

<!-- Agenda: one heading per day with events, upcoming first; earlier days hidden behind a toggle. -->
{#if past.length}
	<button
		type="button"
		onclick={() => (showPast = !showPast)}
		class="mb-4 text-sm text-zinc-400 hover:text-white"
	>
		{showPast ? '▾ Hide' : '▸ Show'} earlier this month ({past.length}
		{past.length === 1 ? 'day' : 'days'})
	</button>
{/if}

{#if days.length === 0}
	<p class="py-12 text-center text-zinc-400">Nothing scheduled.</p>
{/if}

<div class="space-y-6">
	{#each showPast ? days : upcoming as [day, list] (day)}
		<section class={day < today ? 'opacity-60' : ''}>
			<h2
				class="mb-2 text-sm font-semibold uppercase {day === today
					? 'text-red-400'
					: 'text-zinc-400'}"
			>
				{friendlyDate(day)}
			</h2>
			<div class="divide-y divide-zinc-800 rounded-lg bg-zinc-900 ring-1 ring-zinc-800">
				{#each list as event (event.id)}
					<EventRow {event} />
				{/each}
			</div>
		</section>
	{/each}
</div>
