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

<div class="grid grid-cols-7 gap-px overflow-hidden rounded-lg bg-zinc-800 ring-1 ring-zinc-800">
	{#each weekdays as w (w)}
		<div class="bg-zinc-900 py-1.5 text-center text-xs font-medium text-zinc-400">{w}</div>
	{/each}
	{#each days as day (day)}
		{@const list = map.get(day) ?? []}
		{@const inMonth = day.startsWith(month)}
		<button
			type="button"
			onclick={() => (selected = day)}
			class="flex min-h-28 flex-col gap-1 p-1.5 text-left transition hover:bg-zinc-800
				{inMonth ? 'bg-zinc-950' : 'bg-zinc-950/60 text-zinc-600'}
				{selected === day ? 'ring-2 ring-red-500 ring-inset' : ''}"
		>
			<span
				class="flex h-6 w-6 items-center justify-center rounded-full text-xs
					{day === today ? 'bg-red-600 font-bold text-white' : ''}"
			>
				{parseDay(day).getDate()}
			</span>
			{#if list.length}
				<div class="flex flex-wrap gap-1">
					{#each list.slice(0, MAX_THUMBS) as e (e.id)}
						{@const src = tmdbImage(e.posterPath, 'w92')}
						<div
							class="h-14 w-10 overflow-hidden rounded bg-zinc-800 {e.tag
								? 'ring-2 ring-sky-500'
								: ''}"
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
					<span class="text-[10px] text-zinc-400">+{list.length - MAX_THUMBS} more</span>
				{/if}
			{/if}
		</button>
	{/each}
</div>

{#if selected}
	{@const list = map.get(selected) ?? []}
	<section class="mt-6">
		<h2 class="mb-2 text-sm font-semibold text-zinc-400 uppercase">{friendlyDate(selected)}</h2>
		{#if list.length}
			<div class="divide-y divide-zinc-800 rounded-lg bg-zinc-900 ring-1 ring-zinc-800">
				{#each list as event (event.id)}
					<EventRow {event} />
				{/each}
			</div>
		{:else}
			<p class="text-sm text-zinc-500">Nothing scheduled.</p>
		{/if}
	</section>
{/if}
