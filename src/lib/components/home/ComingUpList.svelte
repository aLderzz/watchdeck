<script lang="ts">
	import { resolve } from '$app/paths';
	import { addDays, parseDay, type CalendarEvent } from '#lib/calendar.ts';
	import { plainCode } from '#lib/format.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	/** "Coming up for you" on Home (TV guide look): the next dates for your titles. */
	let { events, today }: { events: CalendarEvent[]; today: string } = $props();

	/** "Today", "Tue 29" this week, "14 Jan" after that. */
	function dayName(day: string): string {
		if (day === today) return 'Today';
		return parseDay(day).toLocaleDateString(
			'en-GB',
			day <= addDays(today, 6)
				? { weekday: 'short', day: 'numeric' }
				: { day: 'numeric', month: 'short' }
		);
	}

	/** The one thing worth knowing: a finale, a return, or just which episode. */
	function note(e: CalendarEvent): string {
		if (e.type === 'movie') return 'Film, out to watch at home';
		const season = Number(/^S(\d+)/.exec(e.code ?? '')?.[1] ?? 0);
		if (e.tag === 'Season premiere' && season > 1) return `Back for season ${season}`;
		if (e.tag === 'Series premiere') return 'New show';
		return e.tag ?? (e.code ? plainCode(e.code) : 'New episode');
	}

	const href = (e: CalendarEvent) =>
		e.type === 'movie'
			? resolve('/movie/[id]', { id: String(e.tmdbId) })
			: resolve('/show/[id]', { id: String(e.tmdbId) });
</script>

{#each events as e (e.id)}
	{@const src = tmdbImage(e.posterPath, 'w92')}
	<a href={href(e)} class="flex h-[60px] items-center gap-3 border-t-2 border-line">
		<span class="w-[62px] shrink-0 font-display text-[23px] leading-none font-bold">
			{dayName(e.date)}
		</span>
		<span class="h-[46px] w-[46px] shrink-0 overflow-hidden rounded bg-raised">
			{#if src}<img {src} alt="" class="h-full w-full object-cover" />{/if}
		</span>
		<span class="min-w-0 flex-1">
			<span class="block truncate text-[17px] leading-tight font-bold">{e.title}</span>
			<span class="block truncate text-sm leading-snug">{note(e)}</span>
		</span>
	</a>
{:else}
	<p class="text-sm text-ink-soft">No dates in the next four weeks.</p>
{/each}
