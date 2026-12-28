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
		class="mb-4 text-sm text-ink-soft hover:text-ink"
	>
		{showPast ? '▾ Hide' : '▸ Show'} earlier this month ({past.length}
		{past.length === 1 ? 'day' : 'days'})
	</button>
{/if}

{#if days.length === 0}
	<p class="py-12 text-center text-ink-soft">Nothing scheduled.</p>
{/if}

<div class="space-y-6">
	{#each showPast ? days : upcoming as [day, list] (day)}
		<section class={day < today ? 'opacity-60' : ''}>
			<h2
				class="mb-2 text-sm font-semibold uppercase {day === today
					? 'text-danger'
					: 'text-ink-soft'}"
			>
				{friendlyDate(day)}
			</h2>
			<div class="divide-y divide-line rounded-lg bg-panel ring-1 ring-line">
				{#each list as event (event.id)}
					<EventRow {event} />
				{/each}
			</div>
		</section>
	{/each}
</div>
