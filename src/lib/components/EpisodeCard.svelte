<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { BLUR_IMAGE, BLUR_TEXT } from '#lib/spoilers.ts';
	import { episodeCode } from '#lib/kodi.ts';
	import { friendlyDate } from '#lib/library.ts';
	import type { Episode } from '#lib/server/tmdb.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from './PlayButton.svelte';

	/**
	 * One episode as a card: still, code, name and a short synopsis, with Play
	 * (episode pages, 0.7.0). Used for "Next up" on show pages and "Up next"
	 * on episode pages. Tapping it opens the episode page.
	 */
	type Props = {
		showId: number;
		showTitle: string;
		episode: Episode;
		/** Small heading above the card, e.g. "Next up". */
		heading: string;
		/** Extra buttons beside Play (e.g. the watched tick). */
		actions?: import('svelte').Snippet;
		/** Show Play (off on show pages, where the big Play button already starts it). */
		play?: boolean;
	};
	let { showId, showTitle, episode, heading, actions, play = true }: Props = $props();

	// These cards are always for an episode you haven't watched yet.
	const hide = $derived(page.data.hideSpoilers === true);
	const code = $derived(episodeCode(episode.season, episode.number));
	const still = $derived(tmdbImage(episode.stillPath, 'w300'));
	const href = $derived(
		resolve('/show/[id]/season/[season]/episode/[episode]', {
			id: String(showId),
			season: String(episode.season),
			episode: String(episode.number)
		})
	);
</script>

<section class="rounded-lg bg-zinc-900 p-3 ring-1 ring-zinc-800">
	<h2 class="mb-2 text-xs font-semibold tracking-wide text-zinc-400 uppercase">{heading}</h2>
	<a {href} class="group flex gap-3">
		<div class="aspect-video w-32 shrink-0 overflow-hidden rounded bg-zinc-800 sm:w-40">
			{#if still}
				<img
					src={still}
					alt=""
					loading="lazy"
					class="h-full w-full object-cover {hide ? BLUR_IMAGE : ''}"
				/>
			{/if}
		</div>
		<div class="min-w-0 flex-1">
			<p class="truncate font-medium group-hover:text-white">
				<span class="font-mono text-xs text-zinc-400">{code}</span>
				{episode.name}
			</p>
			<p class="text-[11px] text-zinc-500">
				{episode.airDate ? friendlyDate(episode.airDate) : 'Date TBA'}{episode.runtime
					? ` · ${episode.runtime}m`
					: ''}
			</p>
			{#if episode.overview}
				<p class="mt-1 line-clamp-2 text-xs text-zinc-400 {hide ? BLUR_TEXT : ''}">
					{episode.overview}
				</p>
			{/if}
		</div>
	</a>
	<div class="mt-3 flex items-center gap-2">
		{#if play}<PlayButton
				label="Play"
				target={{
					type: 'episode',
					tmdbId: showId,
					season: episode.season,
					episode: episode.number
				}}
				what="{showTitle} {code}"
			/>{/if}
		{@render actions?.()}
	</div>
</section>
