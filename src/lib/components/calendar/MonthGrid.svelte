<script lang="ts">
	import { byDay, gridDays, type CalendarEvent } from '#lib/calendar.ts';
	import DayCell from './DayCell.svelte';

	/** The month, with posters filling the days (black glass look). */
	type Props = {
		events: CalendarEvent[];
		month: string;
		today: string;
		/** The day the list below is showing, or null for all of them. */
		chosen: string | null;
		choose: (day: string | null) => void;
	};
	let { events, month, today, chosen, choose }: Props = $props();

	const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
	const days = $derived(gridDays(month));
	const map = $derived(byDay(events));
</script>

<div class="grid grid-cols-7 gap-[5px]">
	{#each weekdays as w, i (i)}
		<span class="text-center text-[13px] text-ink-soft" aria-hidden="true">{w}</span>
	{/each}
	{#each days as day (day)}
		<DayCell
			{day}
			{today}
			events={map.get(day) ?? []}
			outside={!day.startsWith(month)}
			chosen={chosen === day}
			onclick={() => choose(chosen === day ? null : day)}
		/>
	{/each}
</div>
