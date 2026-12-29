<script lang="ts">
	import { resolve } from '$app/paths';
	import { plainCode } from '#lib/format.ts';
	import { freshness, SHOW_STATE_LABEL, type UpNextItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from '../PlayButton.svelte';

	/**
	 * One wide card in Home's Continue row (Home redesign, 0.8.0): the button on
	 * the picture plays, the name opens the page. Shows with something new since
	 * you caught up are tagged.
	 */
	type Props = { item: UpNextItem; backdrop: string | null };
	let { item, backdrop }: Props = $props();

	const fresh = $derived(freshness(item));
	const tag = $derived(fresh ? SHOW_STATE_LABEL[fresh] : item.isNew ? 'New' : null);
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

<div class="w-[158px] shrink-0 sm:w-56">
	<div class="relative h-[92px] overflow-hidden rounded-pic bg-raised sm:h-32">
		<a {href} tabindex="-1" aria-hidden="true" class="absolute inset-0">
			{#if src}<img {src} alt="" loading="lazy" class="h-full w-full object-cover" />{/if}
		</a>
		{#if tag}
			<span
				class="pointer-events-none absolute top-1.5 left-1.5 rounded-lg bg-play px-2 py-0.5 text-[13px] font-semibold text-play-ink"
			>
				{tag}
			</span>
		{/if}
		{#if item.season !== null && item.episode !== null}
			<div class="absolute right-0 bottom-1">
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
		<div class="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-line">
			<div class="h-full bg-accent" style="width: {percent}%"></div>
		</div>
	</div>
	<a {href} class="mt-1.5 block truncate text-base leading-tight font-semibold hover:underline">
		{item.title}
	</a>
	<a href={episodeHref} class="block truncate text-sm text-ink-soft hover:underline">
		{plainCode(item.code)}
	</a>
</div>
