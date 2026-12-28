<script lang="ts">
	import { byDay, gridDays, parseDay, type CalendarEvent } from '#lib/calendar.ts';
	import { friendlyDate } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import EventRow from './EventRow.svelte';

	type Props = { events: CalendarEvent[]; month: string; today: string };

	let { events, month, today }: Props = $props();

	/** Posters shown per cell before "+N more". */
	const MAX_THUMBS = 3;
	const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

	const days = $derived(gridDays(month));
	const map = $derived(byDay(events));
	// Selected day: defaults to today (or the 1st) and resets when the month changes;
	// clicking a day overrides it.
	let selected = $derived<string | null>(today.startsWith(month) ? today : `${month}-01`);
</script>

<div class="grid grid-cols-7 gap-px overflow-hidden rounded-lg bg-raised ring-1 ring-line">
	{#each weekdays as w (w)}
		<div class="bg-panel py-1.5 text-center text-xs font-medium text-ink-soft">{w}</div>
	{/each}
	{#each days as day (day)}
		{@const list = map.get(day) ?? []}
		{@const inMonth = day.startsWith(month)}
		<button
			type="button"
			onclick={() => (selected = day)}
			class="flex min-h-28 flex-col gap-1 p-1.5 text-left transition hover:bg-raised
				{inMonth ? 'bg-page' : 'bg-page/60 text-ink-soft'}
				{selected === day ? 'ring-2 ring-ink ring-inset' : ''}"
		>
			<span
				class="flex h-6 w-6 items-center justify-center rounded-full text-xs
					{day === today ? 'bg-pink font-bold text-ink' : ''}"
			>
				{parseDay(day).getDate()}
			</span>
			{#if list.length}
				<div class="flex flex-wrap gap-1">
					{#each list.slice(0, MAX_THUMBS) as e (e.id)}
						{@const src = tmdbImage(e.posterPath, 'w92')}
						<div
							class="h-14 w-10 overflow-hidden rounded bg-raised {e.tag ? 'ring-2 ring-ink' : ''}"
							title="{e.title}{e.code ? ` ${e.code}` : ''}"
						>
							{#if src}<img
									{src}
									alt={e.title}
									loading="lazy"
									class="h-full w-full object-cover"
								/>{/if}
						</div>
					{/each}
				</div>
				{#if list.length > MAX_THUMBS}
					<span class="text-xs text-ink-soft">+{list.length - MAX_THUMBS} more</span>
				{/if}
			{/if}
		</button>
	{/each}
</div>

{#if selected}
	{@const list = map.get(selected) ?? []}
	<section class="mt-6">
		<h2 class="mb-2 text-[27px]">{friendlyDate(selected)}</h2>
		{#if list.length}
			<div class="divide-y divide-line rounded-lg bg-panel ring-1 ring-line">
				{#each list as event (event.id)}
					<EventRow {event} />
				{/each}
			</div>
		{:else}
			<p class="text-sm text-ink-soft">Nothing scheduled.</p>
		{/if}
	</section>
{/if}
