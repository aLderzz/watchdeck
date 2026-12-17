<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { BLUR_IMAGE, BLUR_TEXT } from '#lib/spoilers.ts';
	import type { SvelteSet } from 'svelte/reactivity';
	import { edit, type EpisodeRef } from '#lib/edit.ts';
	import { friendlyDate } from '#lib/library.ts';
	import type { ShowState } from '#lib/server/title-page.ts';
	import type { Episode, SeasonInfo } from '#lib/server/tmdb.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { trySave } from '#lib/toast.svelte.ts';
	import PlayButton from './PlayButton.svelte';

	type Props = {
		showId: number;
		showTitle: string;
		seasons: SeasonInfo[];
		progress: ShowState;
		/**
		 * Watched "season:episode" keys, shared with the page so the Next up card
		 * and this list stay in step (0.7.0). Updated straight away when ticked,
		 * and put back if a save fails.
		 */
		watched: SvelteSet<string>;
	};
	let { showId, showTitle, seasons, progress, watched }: Props = $props();

	// Blur stills and synopses of unwatched episodes (Settings › Hide spoilers, 0.7.0).
	const hideSpoilers = $derived(page.data.hideSpoilers === true);

	const key = (e: EpisodeRef) => `${e.season}:${e.number}`;
	const today = new Date().toISOString().slice(0, 10);
	const aired = (e: Episode) => !!e.airDate && e.airDate <= today;

	let busy = $state(false);
	// No watched state to go on (e.g. MDBList's daily limit reached, 0.7.1):
	// ticking is paused so a save can't fail halfway or undo what you'd watched.
	const locked = $derived(progress.progressError !== null);

	const episodesOf = (n: number) => progress.episodes[n] ?? [];
	const allEpisodes = $derived(seasons.flatMap((s) => episodesOf(s.number)));

	// Open the season you're in the middle of (or the first one).
	const current = $derived(
		seasons.find((s) => episodesOf(s.number).some((e) => aired(e) && !watched.has(key(e))))
			?.number ?? seasons[0]?.number
	);
	let open = $state<number | null>(null);
	const isOpen = (n: number) => (open ?? current) === n;

	async function change(episodes: Episode[], watch: boolean, message: string) {
		const refs = episodes.map((e) => ({ season: e.season, number: e.number }));
		if (!refs.length || busy || locked) return;
		busy = true;
		for (const r of refs) {
			if (watch) watched.add(key(r));
			else watched.delete(key(r));
		}
		const ok = await trySave(
			() =>
				edit({
					action: watch ? 'episodes-watched' : 'episodes-unwatched',
					tmdbId: showId,
					episodes: refs
				}),
			message
		);
		if (!ok) {
			for (const r of refs) {
				if (watch) watched.delete(key(r));
				else watched.add(key(r));
			}
		}
		busy = false;
	}

	const code = (e: Episode) =>
		`S${String(e.season).padStart(2, '0')}E${String(e.number).padStart(2, '0')}`;

	/**
	 * Ticking an episode with unwatched ones before it asks "just this one or
	 * up to here?" with two big buttons under the row (0.7.0), instead of a
	 * small "Watched up to here" link on every row.
	 */
	let asking = $state<string | null>(null);

	function toggle(e: Episode) {
		const watch = !watched.has(key(e));
		if (watch && upTo(e).length > 1) {
			asking = asking === key(e) ? null : key(e);
			return;
		}
		asking = null;
		void change([e], watch, watch ? `${code(e)} watched` : `${code(e)} unwatched`);
	}

	function justThis(e: Episode) {
		asking = null;
		void change([e], true, `${code(e)} watched`);
	}

	/** Unwatched aired episodes up to and including this one, across seasons. */
	function upTo(e: Episode): Episode[] {
		const i = allEpisodes.indexOf(e);
		return allEpisodes.slice(0, i + 1).filter((x) => aired(x) && !watched.has(key(x)));
	}

	function watchUpTo(e: Episode) {
		asking = null;
		const list = upTo(e);
		void change(list, true, `${list.length} episodes watched`);
	}

	function toggleSeason(n: number, complete: boolean) {
		const eps = episodesOf(n).filter(aired);
		if (complete) {
			if (!confirm(`Unmark all of season ${n}?`)) return;
			void change(eps, false, `Season ${n} unwatched`);
		} else {
			void change(
				eps.filter((e) => !watched.has(key(e))),
				true,
				`Season ${n} watched`
			);
		}
	}
</script>

<section class="mt-10">
	<h2 class="mb-1 text-lg font-semibold">Seasons</h2>
	{#if locked}
		<p class="mb-2 text-xs text-zinc-500">
			Watched ticks unavailable: {progress.progressError} Try again later.
		</p>
	{/if}
	<div class="divide-y divide-zinc-800 rounded-lg ring-1 ring-zinc-800">
		{#each seasons as season (season.number)}
			{@const eps = episodesOf(season.number)}
			{@const airedEps = eps.filter(aired)}
			{@const seen = airedEps.filter((e) => watched.has(key(e))).length}
			{@const complete = airedEps.length > 0 && seen === airedEps.length}
			<div>
				<div class="flex items-center gap-3 px-3 py-2">
					<button
						type="button"
						onclick={() => (open = isOpen(season.number) ? -1 : season.number)}
						aria-expanded={isOpen(season.number)}
						class="flex min-w-0 flex-1 items-center gap-3 text-left"
					>
						<span class="text-zinc-500">{isOpen(season.number) ? '▾' : '▸'}</span>
						<span class="min-w-0 flex-1">
							<span class="block truncate font-medium">{season.name}</span>
							<span class="mt-1 flex items-center gap-2">
								{#if !locked}
									<span class="h-1.5 w-28 overflow-hidden rounded bg-zinc-800">
										<span
											class="block h-full {complete ? 'bg-emerald-600' : 'bg-red-500'}"
											style="width: {airedEps.length ? (seen / airedEps.length) * 100 : 0}%"
										></span>
									</span>
								{/if}
								<span class="text-xs text-zinc-400">
									{locked ? `${airedEps.length} aired` : `${seen}/${airedEps.length}`}{eps.length >
									airedEps.length
										? ` · ${eps.length - airedEps.length} to come`
										: ''}
								</span>
							</span>
						</span>
					</button>
					{#if airedEps.length && !locked}
						<button
							type="button"
							onclick={() => toggleSeason(season.number, complete)}
							disabled={busy || locked}
							class="shrink-0 rounded-md px-2 py-1 text-xs ring-1 disabled:opacity-60 {complete
								? 'text-zinc-400 ring-zinc-700 hover:text-white'
								: 'bg-emerald-800 ring-emerald-600 hover:bg-emerald-700'}"
						>
							{complete ? 'Unmark' : '✓ Season'}
						</button>
					{/if}
				</div>

				{#if isOpen(season.number)}
					<ul class="pb-2">
						{#each eps as e (e.number)}
							{@const isWatched = watched.has(key(e))}
							{@const href = resolve('/show/[id]/season/[season]/episode/[episode]', {
								id: String(showId),
								season: String(e.season),
								episode: String(e.number)
							})}
							{@const still = tmdbImage(e.stillPath, 'w185')}
							<!-- Each row: tick, still, name and a line of synopsis; tap for the episode page (0.7.0). -->
							<li class="px-3 py-2 hover:bg-zinc-900">
								<div class="flex items-center gap-3">
									{#if !locked}
										<button
											type="button"
											onclick={() => toggle(e)}
											disabled={busy || locked || !aired(e)}
											aria-pressed={isWatched}
											aria-label="{code(e)} {isWatched ? 'watched' : 'not watched'}"
											class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm ring-1 transition disabled:opacity-40 {isWatched
												? 'bg-emerald-600 text-white ring-emerald-500'
												: 'text-transparent ring-zinc-600 hover:text-zinc-500 hover:ring-zinc-400'}"
										>
											✓
										</button>
									{/if}
									<!-- The still is a second link to the same page, hidden from screen readers. -->
									<a
										{href}
										tabindex="-1"
										aria-hidden="true"
										class="relative aspect-video w-24 shrink-0 overflow-hidden rounded bg-zinc-800 {isWatched
											? 'opacity-60'
											: ''}"
									>
										{#if still}
											<img
												src={still}
												alt=""
												loading="lazy"
												class="h-full w-full object-cover {hideSpoilers && !isWatched
													? BLUR_IMAGE
													: ''}"
											/>
										{/if}
										<span
											class="absolute bottom-0.5 left-0.5 rounded bg-zinc-950/80 px-1 font-mono text-[10px] text-zinc-300"
										>
											E{e.number}
										</span>
									</a>
									<div class="min-w-0 flex-1">
										<a {href} class="block">
											<span class="block truncate text-sm {isWatched ? 'text-zinc-400' : ''}">
												{e.name}
											</span>
											<span class="block text-[11px] text-zinc-500">
												{e.airDate
													? aired(e)
														? friendlyDate(e.airDate)
														: `Airs ${friendlyDate(e.airDate)}`
													: 'Date TBA'}{e.runtime ? ` · ${e.runtime}m` : ''}{e.rating
													? ` · ★ ${e.rating.value.toFixed(1)}`
													: ''}
											</span>
											{#if e.overview}
												<span
													class="block truncate text-[11px] text-zinc-400 {hideSpoilers &&
													!isWatched
														? BLUR_TEXT
														: ''}"
												>
													{e.overview}
												</span>
											{/if}
										</a>
									</div>
									{#if aired(e)}
										<PlayButton
											variant="small"
											target={{
												type: 'episode',
												tmdbId: showId,
												season: e.season,
												episode: e.number
											}}
											what="{showTitle} {code(e)}"
										/>
									{/if}
								</div>
								{#if asking === key(e)}
									{@const count = upTo(e).length}
									<div class="mt-2 flex gap-2 pl-10">
										<button
											type="button"
											onclick={() => justThis(e)}
											disabled={busy || locked}
											class="flex-1 rounded-md px-3 py-2 text-sm ring-1 ring-zinc-600 hover:bg-zinc-800 disabled:opacity-60"
										>
											Just this one
										</button>
										<button
											type="button"
											onclick={() => watchUpTo(e)}
											disabled={busy || locked}
											class="flex-1 rounded-md bg-emerald-800 px-3 py-2 text-sm font-medium ring-1 ring-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
										>
											Up to here ({count})
										</button>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/each}
	</div>
</section>
