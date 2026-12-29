<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, byDay, parseDay, type CalendarEvent } from '#lib/calendar.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	/**
	 * "This week" on Home: a column for each of the next 7 days. Off by default
	 * since the black glass look (Coming up shows the week), but still in Edit Home.
	 */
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

<!-- Scrolls sideways on phones. -->
<div class="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 md:grid md:grid-cols-7">
	{#each days as day, i (day)}
		{@const list = map.get(day) ?? []}
		<div class="shrink-0 rounded-pic bg-raised p-2 md:w-auto {i === 0 ? 'w-44' : 'w-36'}">
			<p class="mb-2 text-sm font-semibold {i === 0 ? 'text-accent' : 'text-ink-soft'}">
				{dayName(day, i)}
			</p>
			<div class="space-y-2">
				{#each list as e (e.id)}
					{@const src = tmdbImage(e.posterPath, 'w92')}
					<a href={href(e)} class="flex gap-2">
						<div class="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-panel">
							{#if src}<img {src} alt="" loading="lazy" class="h-full w-full object-cover" />{/if}
						</div>
						<div class="min-w-0">
							<p class="truncate text-xs font-medium">{e.title}</p>
							<p class="truncate text-xs text-ink-soft">{e.code ?? e.tag ?? ''}</p>
							{#if e.tag && e.code}<p class="truncate text-xs text-ink-soft">{e.tag}</p>{/if}
						</div>
					</a>
				{:else}
					<p class="text-xs text-ink-soft">Nothing</p>
				{/each}
			</div>
		</div>
	{/each}
</div>
