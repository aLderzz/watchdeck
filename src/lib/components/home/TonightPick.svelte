<script lang="ts">
	import { resolve } from '$app/paths';
	import type { TonightPick } from '#lib/home.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import PlayButton from '../PlayButton.svelte';

	/**
	 * "Pick for tonight" (Home redesign, 0.8.0): one title from your watchlist
	 * that fits your taste. The server sends a handful, best first; Shuffle
	 * steps through them without a reload.
	 */
	let { picks, hasKodi }: { picks: TonightPick[]; hasKodi: boolean } = $props();

	let index = $state(0);
	const pick = $derived(picks[index % picks.length]);
	const poster = $derived(tmdbImage(pick.posterPath, 'w185'));
	const href = $derived(
		pick.type === 'movie'
			? resolve('/movie/[id]', { id: String(pick.tmdbId) })
			: resolve('/show/[id]', { id: String(pick.tmdbId) })
	);
</script>

<div class="flex gap-3.5 rounded-xl bg-zinc-900 p-3 ring-1 ring-zinc-800">
	<a {href} class="w-24 shrink-0">
		<div class="aspect-[2/3] overflow-hidden rounded-md bg-zinc-800">
			{#if poster}<img src={poster} alt="" class="h-full w-full object-cover" />{/if}
		</div>
	</a>
	<div class="flex min-w-0 flex-1 flex-col gap-1">
		<a {href} class="text-[17px] leading-tight font-bold hover:underline">{pick.title}</a>
		<p class="text-xs text-zinc-400">{pick.meta}</p>
		<p class="text-xs leading-snug text-zinc-300">{pick.why}</p>
		<div class="mt-auto flex items-center gap-2 pt-2">
			<div class="min-w-0 flex-1">
				{#if !hasKodi}
					<!-- No Kodi box yet: Play would be hidden, so offer the title page. -->
					<a
						{href}
						class="flex w-full justify-center rounded-md bg-zinc-100 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-white"
					>
						Details
					</a>
				{/if}
				<PlayButton
					target={pick.type === 'movie'
						? { type: 'movie', tmdbId: pick.tmdbId }
						: { type: 'show', tmdbId: pick.tmdbId }}
					label="Play"
					what={pick.title}
					wide
				/>
			</div>
			{#if picks.length > 1}
				<button
					type="button"
					onclick={() => (index = (index + 1) % picks.length)}
					aria-label="Shuffle: pick another"
					title="Pick another"
					class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-zinc-950 ring-1 ring-zinc-700 hover:bg-zinc-800"
				>
					<svg
						viewBox="0 0 24 24"
						aria-hidden="true"
						class="h-[18px] w-[18px] fill-none stroke-current stroke-2"
						stroke-linecap="round"
						stroke-linejoin="round"
					>
						<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
					</svg>
				</button>
			{/if}
		</div>
	</div>
</div>
