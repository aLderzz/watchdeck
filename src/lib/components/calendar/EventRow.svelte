<script lang="ts">
	import { resolve } from '$app/paths';
	import { eventNote, shortDay, type CalendarEvent } from '#lib/calendar.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	/** One date for one of your titles, with a wide picture (black glass look). */
	type Props = {
		event: CalendarEvent;
		today: string;
		/** Wide artwork, when the page has it; else the poster, cropped. */
		wide?: string | null;
		/** The Calendar's fuller line: the episode's name and where to watch. */
		full?: boolean;
	};
	let { event, today, wide = null, full = false }: Props = $props();

	const href = $derived(
		event.type === 'movie'
			? resolve('/movie/[id]', { id: String(event.tmdbId) })
			: resolve('/show/[id]', { id: String(event.tmdbId) })
	);
	const src = $derived(tmdbImage(wide, 'w300') ?? tmdbImage(event.posterPath, 'w185'));
</script>

<a
	{href}
	class="flex min-h-[76px] items-center gap-3 border-t border-line py-2 {event.date < today
		? 'opacity-70'
		: ''}"
>
	<span class="h-14 w-[84px] shrink-0 overflow-hidden rounded-[10px] bg-raised">
		{#if src}
			<img {src} alt="" loading="lazy" class="h-full w-full object-cover object-[50%_25%]" />
		{/if}
	</span>
	<span class="min-w-0 flex-1">
		<span class="line-clamp-2 text-[17px] leading-tight font-semibold">{event.title}</span>
		<span class="mt-0.5 line-clamp-2 text-[15px] leading-snug text-ink-soft">
			{eventNote(event, full)}
		</span>
	</span>
	<span class="shrink-0 text-base font-semibold text-accent">{shortDay(event.date, today)}</span>
</a>
