<script lang="ts">
	import { resolve } from '$app/paths';
	import type { CalendarEvent } from '#lib/calendar.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';

	let { event }: { event: CalendarEvent } = $props();

	const href = $derived(
		event.type === 'movie'
			? resolve('/movie/[id]', { id: String(event.tmdbId) })
			: resolve('/show/[id]', { id: String(event.tmdbId) })
	);
	const poster = $derived(tmdbImage(event.posterPath, 'w92'));
	const tagClass = $derived(
		event.caughtUp
			? 'bg-emerald-600'
			: event.tag?.includes('premiere')
				? 'bg-sky-600'
				: event.tag?.includes('finale')
					? 'bg-amber-600'
					: 'bg-violet-600'
	);
</script>

<!-- Premieres of shows you're caught up on get a green edge and label (Phase 12). -->
<a
	{href}
	class="flex items-center gap-3 px-3 py-2 hover:bg-zinc-800/60 {event.caughtUp
		? 'border-l-2 border-emerald-500 bg-emerald-950/20'
		: ''}"
>
	<div class="h-14 w-10 shrink-0 overflow-hidden rounded bg-zinc-800">
		{#if poster}<img src={poster} alt="" loading="lazy" class="h-full w-full object-cover" />{/if}
	</div>
	<div class="min-w-0 flex-1">
		<p class="truncate text-sm font-medium">
			{event.title}
			{#if event.onWatchlist}<span class="ml-1 text-[10px] text-sky-400" title="On your watchlist">
					● Watchlist
				</span>{/if}
		</p>
		<p class="truncate text-xs text-zinc-400">
			{#if event.code}<span class="font-mono">{event.code}</span>{/if}
			{event.episodeTitle ?? event.detail ?? (event.type === 'movie' ? 'Film' : '')}
		</p>
		{#if event.tag}
			<span class="mt-1 inline-block rounded px-1.5 text-[10px] font-semibold {tagClass}">
				{event.tag}
			</span>
			{#if event.caughtUp}<span class="ml-1 text-[10px] text-emerald-400">
					You're caught up
				</span>{/if}
		{/if}
	</div>
	<span class="flex shrink-0 gap-1">
		{#each event.providers.slice(0, 2) as p (p.id)}
			{@const logo = tmdbImage(p.logoPath, 'w45')}
			{#if logo}<img src={logo} alt={p.name} title={p.name} class="h-6 w-6 rounded" />{/if}
		{/each}
	</span>
</a>
