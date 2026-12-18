<script lang="ts">
	import { resolve } from '$app/paths';
	import { edit } from '#lib/edit.ts';
	import { freshness, friendlyDate, SHOW_STATE_LABEL, type UpNextItem } from '#lib/library.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { trySave } from '#lib/toast.svelte.ts';
	import PlayButton from './PlayButton.svelte';

	let { item }: { item: UpNextItem } = $props();
	// "New season" / "New episode" when you were caught up and it aired lately.
	const fresh = $derived(freshness(item));

	const poster = $derived(tmdbImage(item.posterPath, 'w185'));
	const percent = $derived(item.total ? Math.round((item.watched / item.total) * 100) : 0);
	const left = $derived(Math.max(item.total - item.watched, 0));

	// The episode line opens the episode page (0.7.0); poster and title open the show.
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

	let saving = $state(false);
	let done = $state(false);

	/**
	 * Tick off the next episode. MDBList takes a minute or so to move Up Next
	 * on, so the card shows it as done rather than reloading stale data.
	 */
	async function markWatched() {
		if (saving || done || item.season === null || item.episode === null) return;
		saving = true;
		const ok = await trySave(
			() =>
				edit({
					action: 'episodes-watched',
					tmdbId: item.tmdbId,
					episodes: [{ season: item.season!, number: item.episode! }]
				}),
			`${item.title} ${item.code} watched`
		);
		if (ok) done = true;
		saving = false;
	}
</script>

<div class="relative transition {done ? 'opacity-50' : ''}">
	<div
		class="flex h-full gap-3 rounded-lg bg-zinc-900 p-3 ring-1 ring-zinc-800 transition hover:ring-red-500"
	>
		<div class="relative w-20 shrink-0">
			<a href={showHref} class="block">
				<div class="aspect-[2/3] overflow-hidden rounded bg-zinc-800">
					{#if poster}<img
							src={poster}
							alt=""
							loading="lazy"
							class="h-full w-full object-cover"
						/>{/if}
				</div>
			</a>
			<!-- Play on the poster (0.9.5): one tap, no long-press. Outside the link,
			     as a button inside <a> isn't valid HTML. -->
			{#if item.season !== null && item.episode !== null}
				<div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
					<PlayButton
						variant="icon"
						target={{
							type: 'episode',
							tmdbId: item.tmdbId,
							season: item.season,
							episode: item.episode
						}}
						what="{item.title} {item.code}"
					/>
				</div>
			{/if}
		</div>
		<div class="flex min-w-0 flex-1 flex-col">
			<a href={showHref} class="truncate pr-10 font-medium hover:underline">{item.title}</a>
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
			<div class="mt-auto pt-2">
				<div class="h-1.5 overflow-hidden rounded bg-zinc-800">
					<div class="h-full bg-red-500" style="width: {percent}%"></div>
				</div>
				<div class="mt-1 flex items-center justify-between gap-2">
					<span class="text-[10px] text-zinc-500">
						{#if done}✓ {item.code} watched · next one shortly{:else}{item.watched}/{item.total} · {left}
							left{/if}
					</span>
					<span class="flex gap-1">
						{#each item.providers.slice(0, 3) as p (p.id)}
							{@const logo = tmdbImage(p.logoPath, 'w45')}
							{#if logo}<img src={logo} alt={p.name} title={p.name} class="h-5 w-5 rounded" />{/if}
						{/each}
					</span>
				</div>
			</div>
		</div>
	</div>
	{#if item.season !== null && item.episode !== null}
		<!-- Outside the links: a button inside <a> isn't valid HTML. -->
		<button
			type="button"
			onclick={markWatched}
			disabled={saving || done}
			aria-label="Mark {item.code} watched"
			title="Mark {item.code} watched"
			class="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-base ring-1 transition {done
				? 'bg-emerald-700 ring-emerald-500'
				: 'ring-zinc-600 hover:bg-emerald-700 hover:ring-emerald-500'} {saving
				? 'animate-pulse'
				: ''}"
		>
			✓
		</button>
	{/if}
</div>
