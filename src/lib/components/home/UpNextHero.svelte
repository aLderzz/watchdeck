<script lang="ts">
	import { resolve } from '$app/paths';
	import { plainCode } from '#lib/format.ts';
	import { freshness, friendlyDate, type UpNextItem } from '#lib/library.ts';
	import PlayButton from '../PlayButton.svelte';

	/**
	 * Home's big "Up next" card (Home redesign, 0.8.0): the one thing most
	 * likely to be watched tonight, on the episode's still (or the show's
	 * backdrop), with a large Play button. The artwork arrives a moment after
	 * the page, so its space is kept.
	 * Black glass look: the picture fades into the page, with a panel over its foot.
	 */
	type Props = { item: UpNextItem; src: string | null };
	let { item, src }: Props = $props();

	const fresh = $derived(freshness(item));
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

<a
	href={showHref}
	tabindex="-1"
	aria-hidden="true"
	class="-mx-3 block h-[330px] bg-raised fade-down sm:mx-0 sm:h-[400px] sm:overflow-hidden sm:rounded-panel"
>
	{#if src}<img {src} alt="" class="h-full w-full object-cover" />{/if}
</a>
<div class="relative -mt-[34px] flex items-center gap-3 glass px-4 py-[15px]">
	<div class="min-w-0 flex-1">
		<h2 class="text-[23px]"><a href={showHref} class="line-clamp-2">{item.title}</a></h2>
		<p class="mt-1 text-base text-ink-soft">
			<a href={episodeHref} class="line-clamp-1">
				{[plainCode(item.code), item.episodeTitle].filter(Boolean).join(', ')}
			</a>
		</p>
		<p class="mt-0.5 text-[15px] {fresh ? 'text-accent' : 'text-ink-soft'}">{status}</p>
	</div>
	{#if item.season !== null && item.episode !== null}
		<PlayButton
			target={{
				type: 'episode',
				tmdbId: item.tmdbId,
				season: item.season,
				episode: item.episode
			}}
			variant="large"
			what="{item.title} {item.code}"
		/>
	{/if}
</div>
