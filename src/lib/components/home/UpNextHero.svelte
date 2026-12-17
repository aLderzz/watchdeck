<script lang="ts">
	import { resolve } from '$app/paths';
	import { freshness, friendlyDate, SHOW_STATE_LABEL, type UpNextItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from '../PlayButton.svelte';

	/**
	 * Home's big "Up next" card (Home redesign, 0.8.0): the one thing most
	 * likely to be watched tonight, on the episode's still (or the show's
	 * backdrop), with a large Play button. The artwork arrives a moment after
	 * the page, so the card is drawn first on a plain background.
	 */
	type Props = { item: UpNextItem; image: string | null; hasKodi: boolean };
	let { item, image, hasKodi }: Props = $props();

	const fresh = $derived(freshness(item));
	const src = $derived(tmdbImage(image, 'w780'));
	// "aired yesterday", "aired Fri 12 Dec": lower case only for the relative words.
	const aired = $derived.by(() => {
		if (!item.airDate) return '';
		const d = friendlyDate(item.airDate);
		return ` · aired ${d === 'Today' || d === 'Yesterday' ? d.toLowerCase() : d}`;
	});
	const percent = $derived(item.total ? Math.round((item.watched / item.total) * 100) : 0);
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

<div class="relative h-72 overflow-hidden rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 sm:h-80">
	{#if src}
		<img {src} alt="" class="absolute inset-0 h-full w-full object-cover" />
	{/if}
	<!-- Darken the bottom so the text stays readable on any picture. -->
	<div
		class="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-transparent"
	></div>
	<div class="absolute inset-x-4 bottom-4 flex flex-col gap-1">
		<p
			class="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-zinc-300 uppercase"
		>
			Up next
			{#if fresh}<span
					class="rounded bg-emerald-700 px-1.5 font-semibold tracking-normal text-white normal-case"
				>
					{SHOW_STATE_LABEL[fresh]}
				</span>{/if}
		</p>
		<a href={showHref} class="truncate text-2xl leading-tight font-extrabold hover:underline">
			{item.title}
		</a>
		<a href={episodeHref} class="truncate text-sm text-zinc-200 hover:underline">
			<span class="font-mono text-xs text-zinc-400">{item.code}</span>
			{item.episodeTitle ?? ''}{aired}
		</a>
		<div class="mt-1 h-1 overflow-hidden rounded bg-zinc-800">
			<div class="h-full bg-red-500" style="width: {percent}%"></div>
		</div>
		<div class="mt-2">
			{#if hasKodi && item.season !== null && item.episode !== null}
				<PlayButton
					target={{
						type: 'episode',
						tmdbId: item.tmdbId,
						season: item.season,
						episode: item.episode
					}}
					label="Play {item.code}"
					what="{item.title} {item.code}"
					wide
				/>
			{:else}
				<a
					href={episodeHref}
					class="flex w-full justify-center rounded-md bg-zinc-100 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-white sm:inline-flex sm:w-auto sm:px-4 sm:py-1.5"
				>
					Open {item.code}
				</a>
			{/if}
		</div>
	</div>
</div>
