<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, byDay, parseDay, type CalendarEvent } from '#lib/calendar.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	type Props = { events: CalendarEvent[]; today: string };

	let { events, today }: Props = $props();

	const days = $derived(Array.from({ length: 7 }, (_, i) => addDays(today, i)));
	const map = $derived(byDay(events));

	function dayName(day: string, i: number): string {
		if (i === 0) return 'Today';
		if (i === 1) return 'Tomorrow';
		return parseDay(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
	}

	const href = (e: CalendarEvent) =>
		e.type === 'movie'
			? resolve('/movie/[id]', { id: String(e.tmdbId) })
			: resolve('/show/[id]', { id: String(e.tmdbId) });
</script>

<!-- Next 7 days, one column each; scrolls sideways on phones. -->
<div class="flex gap-2 overflow-x-auto pb-2 md:grid md:grid-cols-7">
	{#each days as day, i (day)}
		{@const list = map.get(day) ?? []}
		<!-- Today stands out (Home redesign, 0.8.0: it replaced the "Out today" row). -->
		<div
			class="shrink-0 rounded-lg p-2 ring-1 md:w-auto {i === 0
				? 'w-44 bg-peach ring-ink'
				: 'w-36 bg-panel ring-line'}"
		>
			<p class="mb-2 text-xs font-semibold uppercase {i === 0 ? 'text-danger' : 'text-ink-soft'}">
				{dayName(day, i)}
			</p>
			{#if list.length === 0}
				<p class="text-xs text-ink-soft">—</p>
			{/if}
			<div class="space-y-2">
				{#each list as e (e.id)}
					{@const src = tmdbImage(e.posterPath, 'w92')}
					<a href={href(e)} class="flex gap-2 rounded hover:bg-raised">
						<div
							class="h-12 w-8 shrink-0 overflow-hidden rounded bg-raised {e.tag
								? 'ring-2 ring-ink'
								: ''}"
						>
							{#if src}<img {src} alt="" loading="lazy" class="h-full w-full object-cover" />{/if}
						</div>
						<div class="min-w-0">
							<p class="truncate text-xs font-medium">{e.title}</p>
							<p class="truncate text-xs text-ink-soft">{e.code ?? e.tag ?? ''}</p>
							{#if e.tag && e.code}<p class="truncate text-xs text-ink-soft">{e.tag}</p>{/if}
						</div>
					</a>
				{/each}
			</div>
		</div>
	{/each}
</div>
