<script lang="ts">
	import { parseDay, type CalendarEvent } from '#lib/calendar.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	/**
	 * One day in Home's week or the Calendar's month (black glass look): filled
	 * with the first poster of that day, and a count when there's more than one.
	 */
	type Props = {
		day: string;
		events: CalendarEvent[];
		today: string;
		chosen: boolean;
		onclick: () => void;
		/** A day of the month before or after. */
		outside?: boolean;
	};
	let { day, events, today, chosen, onclick, outside = false }: Props = $props();

	const src = $derived(tmdbImage(events.find((e) => e.posterPath)?.posterPath ?? null, 'w185'));
	const label = $derived.by(() => {
		const date = parseDay(day).toLocaleDateString('en-GB', {
			weekday: 'long',
			day: 'numeric',
			month: 'long'
		});
		return `${date}: ${events.length ? events.map((e) => e.title).join(', ') : 'nothing'}`;
	});
</script>

<button
	type="button"
	{onclick}
	aria-label={label}
	aria-pressed={chosen}
	aria-current={day === today ? 'date' : undefined}
	class="relative h-[66px] min-w-0 overflow-hidden rounded-[10px] sm:h-28 {chosen
		? 'bg-selected'
		: 'bg-raised'} {outside ? 'opacity-55' : ''}"
>
	{#if src}
		<img {src} alt="" loading="lazy" class="absolute inset-0 h-full w-full object-cover" />
	{/if}
	{#if events.length > 1}
		<span
			class="absolute top-0 right-0 min-w-5 rounded-bl-lg bg-on-art px-1 text-[13px] leading-5 font-semibold"
		>
			{events.length}
		</span>
	{/if}
	<span
		class="absolute bottom-0 left-0 min-w-6 rounded-tr-lg px-1.5 text-[15px] leading-6 font-semibold {events.length
			? 'bg-on-art'
			: ''} {day === today || chosen ? 'text-selected-ink' : 'text-ink'}"
	>
		{parseDay(day).getDate()}
	</span>
	{#if day === today || chosen}
		<!-- Drawn last, so the picture doesn't cover it. -->
		<span class="absolute inset-0 rounded-[10px] border-2 border-accent"></span>
	{/if}
</button>
