<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshness, friendlyDate, SHOW_STATE_LABEL, type UpNextItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from './PlayButton.svelte';

	/** Home screen "Continue watching" card: next episode with a big Play button (Phase 11). */
	let { item }: { item: UpNextItem } = $props();
	// "New season" / "New episode" when you were caught up and it aired lately.
	const fresh = $derived(freshness(item));

	const poster = $derived(tmdbImage(item.posterPath, 'w185'));
	const percent = $derived(item.total ? Math.round((item.watched / item.total) * 100) : 0);
	const href = $derived(resolve('/show/[id]', { id: String(item.tmdbId) }));
	// The episode line opens the episode page (0.7.0).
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

<div class="flex gap-3 rounded-xl bg-zinc-900 p-3 ring-1 ring-zinc-800">
	<a {href} class="w-20 shrink-0">
		<div class="aspect-[2/3] overflow-hidden rounded-md bg-zinc-800">
			{#if poster}<img src={poster} alt="" class="h-full w-full object-cover" />{/if}
		</div>
	</a>
	<div class="flex min-w-0 flex-1 flex-col">
		<a {href} class="truncate font-semibold hover:underline">{item.title}</a>
		<a href={episodeHref} class="truncate text-sm text-zinc-300 hover:underline">
			<span class="font-mono text-xs text-zinc-400">{item.code}</span>
			{item.episodeTitle ?? ''}
		</a>
		<p class="mt-0.5 text-xs text-zinc-500">
			{#if fresh}<span class="mr-1 rounded bg-emerald-600 px-1 font-semibold text-white">
					{SHOW_STATE_LABEL[fresh]}
				</span>{:else if item.isNew}<span
					class="mr-1 rounded bg-sky-600 px-1 font-semibold text-white"
				>
					NEW
				</span>{/if}
			{item.airDate ? `Aired ${friendlyDate(item.airDate)}` : ''}
		</p>
		<div class="mt-2 h-1 overflow-hidden rounded bg-zinc-800">
			<div class="h-full bg-red-500" style="width: {percent}%"></div>
		</div>
		{#if item.season !== null && item.episode !== null}
			<div class="mt-auto pt-3">
				<PlayButton
					target={{
						type: 'episode',
						tmdbId: item.tmdbId,
						season: item.season,
						episode: item.episode
					}}
					label="Play {item.code}"
					what="{item.title} {item.code}"
				/>
			</div>
		{/if}
	</div>
</div>
