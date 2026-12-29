<script lang="ts">
	import { addDays, byDay, parseDay, type CalendarEvent } from '#lib/calendar.ts';
	import DayCell from '../calendar/DayCell.svelte';
	import EventRow from '../calendar/EventRow.svelte';

	/**
	 * "Coming up" on Home (black glass look): the next seven days, then the next
	 * few dates for your titles. Tap a day to see only that day, and again to
	 * see them all.
	 */
	type Props = {
		/** The next few dates, one per title. */
		events: CalendarEvent[];
		/** Everything in the next seven days. */
		week: CalendarEvent[];
		today: string;
		/** Wide artwork by "show-101", once it has loaded. */
		wide: Record<string, string | null>;
	};
	let { events, week, today, wide }: Props = $props();

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(today, i)));
	const map = $derived(byDay(week));
	let chosen = $state<string | null>(null);
	const rows = $derived(chosen ? (map.get(chosen) ?? []) : events);
</script>

<div class="mb-3.5 grid grid-cols-7 gap-[5px]">
	{#each days as day (day)}
		<div class="flex min-w-0 flex-col gap-1">
			<span class="text-center text-[13px] text-ink-soft" aria-hidden="true">
				{parseDay(day).toLocaleDateString('en-GB', { weekday: 'narrow' })}
			</span>
			<DayCell
				{day}
				{today}
				events={map.get(day) ?? []}
				chosen={chosen === day}
				onclick={() => (chosen = chosen === day ? null : day)}
			/>
		</div>
	{/each}
</div>
<div aria-live="polite">
	{#each rows as e (e.id)}
		<EventRow event={e} {today} wide={wide[`${e.type}-${e.tmdbId}`]} />
	{:else}
		<p class="border-t border-line pt-3.5 text-base text-ink-soft">
			{chosen
				? 'Nothing you follow is on that day.'
				: 'Nothing you follow is due in the next four weeks.'}
		</p>
	{/each}
</div>
