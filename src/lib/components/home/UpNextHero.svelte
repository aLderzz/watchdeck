<script lang="ts">
	import { resolve } from '$app/paths';
	import { plainCode } from '#lib/format.ts';
	import { freshness, friendlyDate, type UpNextItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from '../PlayButton.svelte';

	/**
	 * Home's big "Up next" card (Home redesign, 0.8.0): the one thing most
	 * likely to be watched tonight, on the episode's still (or the show's
	 * backdrop), with a large Play button. The artwork arrives a moment after
	 * the page, so the card is drawn first on a plain background.
	 * TV guide look: a full-width navy block, picture on the left.
	 */
	type Props = { item: UpNextItem; image: string | null };
	let { item, image }: Props = $props();

	const fresh = $derived(freshness(item));
	const src = $derived(tmdbImage(image, 'w780'));
	/** "New yesterday" for something that aired since you caught up, else how far you are. */
	const status = $derived.by(() => {
		if (fresh && item.airDate) {
			const d = friendlyDate(item.airDate);
			const when = d === 'Today' || d === 'Yesterday' ? d.toLowerCase() : d;
			return `${fresh === 'new-season' ? 'New season' : 'New'} ${when}`;
		}
		return item.total ? `${item.watched} of ${item.total} watched` : '';
	});
	const showHref = $derived(resolve('/show/[id]', { id: String(item.tmdbId) }));
	const episodeHref = $derived(
		item.season !== null && item.episode !== null
			? resolve('/show/[id]/season/[season]/episode/[episode]', {
					id: String(item.tmdbId),
					season: String(item.season),
					episode: String(item.episode)
				})
			: showHref
	);
</script>

<div class="-mx-4 flex min-h-40 bg-night text-white sm:overflow-hidden sm:rounded-lg">
	<a href={showHref} tabindex="-1" aria-hidden="true" class="relative w-[138px] shrink-0 sm:w-72">
		{#if src}
			<img {src} alt="" class="absolute inset-0 h-full w-full object-cover" />
		{:else}
			<span class="absolute inset-0 bg-night-track"></span>
		{/if}
	</a>
	<div class="flex min-w-0 flex-1 flex-col justify-between gap-3 px-4 py-3.5">
		<div>
			<h2 class="text-[32px] leading-none">
				<a href={showHref} class="line-clamp-2">{item.title}</a>
			</h2>
			<p class="mt-1.5 text-[15px] leading-[1.35]">
				<a href={episodeHref} class="line-clamp-1">
					{[plainCode(item.code), item.episodeTitle].filter(Boolean).join(', ')}
				</a>
				{status}
			</p>
		</div>
		{#if item.season !== null && item.episode !== null}
			<div>
				<PlayButton
					target={{
						type: 'episode',
						tmdbId: item.tmdbId,
						season: item.season,
						episode: item.episode
					}}
					label="Play"
					what="{item.title} {item.code}"
				/>
			</div>
		{/if}
	</div>
</div>
