<script lang="ts">
	import { resolve } from '$app/paths';
	import { plainCode } from '#lib/format.ts';
	import { freshness, SHOW_STATE_LABEL, type UpNextItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from '../PlayButton.svelte';

	/**
	 * One wide card in Home's "Continue watching" row (Home redesign, 0.8.0).
	 * Replaces the tall ContinueCard so a phone shows more shows at a glance.
	 * Shows with something new since you caught up carry the green tag that
	 * the old "New for you" section had.
	 */
	type Props = { item: UpNextItem; backdrop: string | null };
	let { item, backdrop }: Props = $props();

	const fresh = $derived(freshness(item));
	// The show's backdrop when it has loaded, else its poster (cropped).
	const src = $derived(tmdbImage(backdrop, 'w500') ?? tmdbImage(item.posterPath, 'w342'));
	const percent = $derived(item.total ? Math.round((item.watched / item.total) * 100) : 0);
	const href = $derived(resolve('/show/[id]', { id: String(item.tmdbId) }));
	const episodeHref = $derived(
		item.season !== null && item.episode !== null
			? resolve('/show/[id]/season/[season]/episode/[episode]', {
					id: String(item.tmdbId),
					season: String(item.season),
					episode: String(item.episode)
				})
			: href
	);
</script>

<div class="w-56 shrink-0 sm:w-64">
	<div class="relative aspect-video overflow-hidden rounded-lg bg-raised ring-1 ring-line">
		<a {href} aria-label={item.title} class="absolute inset-0">
			{#if src}<img {src} alt="" loading="lazy" class="h-full w-full object-cover" />{/if}
		</a>
		{#if fresh}
			<span
				class="pointer-events-none absolute top-2 left-2 rounded bg-teal px-1.5 text-xs font-bold text-ink"
			>
				{SHOW_STATE_LABEL[fresh]}
			</span>
		{:else if item.isNew}
			<span
				class="pointer-events-none absolute top-2 left-2 rounded bg-night px-1.5 text-xs font-bold text-white"
			>
				NEW
			</span>
		{/if}
		{#if item.season !== null && item.episode !== null}
			<!-- Play in the middle of the artwork (0.9.5), so it reads as the tile's main action. -->
			<div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
				<PlayButton
					target={{
						type: 'episode',
						tmdbId: item.tmdbId,
						season: item.season,
						episode: item.episode
					}}
					variant="icon"
					what="{item.title} {item.code}"
				/>
			</div>
		{/if}
		<div class="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-panel">
			<div class="h-full bg-pink" style="width: {percent}%"></div>
		</div>
	</div>
	<a {href} class="mt-1.5 block truncate text-sm font-semibold hover:underline">{item.title}</a>
	<a href={episodeHref} class="block truncate text-xs text-ink-soft hover:underline">
		{[plainCode(item.code), item.episodeTitle].filter(Boolean).join(', ')}
	</a>
</div>
