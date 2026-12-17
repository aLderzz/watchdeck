<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { CheckResult } from '#lib/api-status.ts';
	import { edit, type EditAction } from '#lib/edit.ts';
	import { friendlyDate } from '#lib/library.ts';
	import type { Play } from '#lib/server/library.ts';
	import type { TitleDetails } from '#lib/server/tmdb.ts';
	import { trySave } from '#lib/toast.svelte.ts';

	type Props = {
		title: TitleDetails;
		library: CheckResult<{ onWatchlist: boolean; watched: boolean }>;
		plays: CheckResult<Play[]>;
		/** Shows only: whether you've dropped it. */
		dropped: boolean | null;
		/** Opens the trailer, when there is one. */
		ontrailer?: () => void;
	};

	let { title, library, plays, dropped, ontrailer }: Props = $props();

	// Optimistic state: starts from the server data, flips straight away when tapped.
	let onWatchlist = $derived(library.ok && library.data.onWatchlist);
	let isDropped = $derived(dropped ?? false);
	let busy = $state(false);
	let pickingDate = $state(false);
	let date = $state(new Date().toISOString().slice(0, 10));
	let showPlays = $state(false);

	const playList = $derived(plays.ok ? plays.data : []);
	const watched = $derived(library.ok && library.data.watched);
	const today = new Date().toISOString().slice(0, 10);

	/** Save a change; `reload` refetches the page so plays and marks are exact. */
	async function save(change: EditAction, message: string, undo?: () => void, reload = false) {
		busy = true;
		const ok = await trySave(() => edit(change), message);
		if (!ok) undo?.();
		else if (reload) await invalidateAll();
		busy = false;
	}

	function toggleWatchlist() {
		const adding = !onWatchlist;
		onWatchlist = adding;
		void save(
			{
				action: adding ? 'watchlist-add' : 'watchlist-remove',
				type: title.type,
				tmdbId: title.id
			},
			adding ? 'Added to your watchlist' : 'Removed from your watchlist',
			() => (onWatchlist = !adding)
		);
	}

	function markWatched(at?: string) {
		pickingDate = false;
		void save(
			{ action: 'movie-watched', tmdbId: title.id, watchedAt: at },
			at ? `Marked watched on ${friendlyDate(at)}` : 'Marked watched',
			undefined,
			true
		);
	}

	function removePlay(play: Play) {
		if (!confirm(`Remove the play from ${friendlyDate(play.watchedAt)}?`)) return;
		void save(
			{ action: 'play-remove', type: 'movie', tmdbId: title.id, playId: play.playId },
			'Play removed',
			undefined,
			true
		);
	}

	function toggleDropped() {
		const dropping = !isDropped;
		if (dropping && !confirm(`Drop ${title.title}? It will leave Up Next.`)) return;
		isDropped = dropping;
		void save(
			{ action: dropping ? 'show-drop' : 'show-undrop', tmdbId: title.id },
			dropping ? 'Dropped. It won’t appear in Up Next.' : 'Back in Up Next',
			() => (isDropped = !dropping)
		);
	}

	const button = 'rounded-md px-3 py-1.5 text-sm font-medium ring-1 transition disabled:opacity-60';
	const tile =
		'flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-xs font-medium ring-1 transition disabled:opacity-60';
	const plain = 'bg-zinc-800/80 ring-zinc-700 hover:bg-zinc-700';
</script>

<!-- Equal-width tiles (Phase 12): icon over a short label, easy to hit on a phone. -->
<div class="mt-4 grid auto-cols-fr grid-flow-col gap-2 sm:max-w-lg">
	{#if ontrailer}
		<button type="button" onclick={ontrailer} class="{tile} {plain}">
			<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-current">
				<path d="M4 2.5v11l9.5-5.5z" />
			</svg>
			Trailer
		</button>
	{/if}
	{#if library.ok}
		<button
			type="button"
			onclick={toggleWatchlist}
			disabled={busy}
			aria-pressed={onWatchlist}
			class="{tile} {onWatchlist ? 'bg-sky-700/90 ring-sky-500' : plain}"
		>
			<span class="text-base leading-4" aria-hidden="true">{onWatchlist ? '✓' : '＋'}</span>
			{onWatchlist ? 'On watchlist' : 'Watchlist'}
		</button>

		{#if title.type === 'movie'}
			<button
				type="button"
				onclick={() => markWatched()}
				disabled={busy}
				class="{tile} {watched ? plain : 'bg-emerald-700/90 ring-emerald-500'}"
			>
				<span class="text-base leading-4" aria-hidden="true">{watched ? '＋' : '✓'}</span>
				{watched ? 'Watched again' : 'Mark watched'}
			</button>
			<button
				type="button"
				onclick={() => (pickingDate = !pickingDate)}
				disabled={busy}
				aria-expanded={pickingDate}
				class="{tile} {plain}"
			>
				<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-none stroke-current">
					<rect x="2" y="3" width="12" height="11" rx="1.5" stroke-width="1.4" />
					<path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3" stroke-width="1.4" />
				</svg>
				Other date
			</button>
		{/if}

		{#if title.type === 'show' && (watched || isDropped)}
			<button type="button" onclick={toggleDropped} disabled={busy} class="{tile} {plain}">
				{#if isDropped}<span class="text-base leading-4" aria-hidden="true">↺</span>{:else}<svg
						viewBox="0 0 16 16"
						aria-hidden="true"
						class="h-4 w-4 fill-none stroke-current"
						stroke-width="1.6"
						stroke-linecap="round"
					>
						<circle cx="8" cy="8" r="6" /><path d="M3.8 12.2l8.4-8.4" />
					</svg>{/if}
				{isDropped ? 'Resume show' : 'Drop show'}
			</button>
		{/if}
	{/if}
</div>

{#if library.ok}
	{#if isDropped && title.type === 'show'}<p class="mt-2 text-xs text-zinc-400">
			You dropped this show.
		</p>{/if}

	{#if pickingDate}
		<div class="mt-2 flex flex-wrap items-center gap-2 text-sm">
			<input
				type="date"
				bind:value={date}
				max={today}
				class="rounded-md bg-zinc-900 px-2 py-1 ring-1 ring-zinc-700"
			/>
			<button
				type="button"
				onclick={() => markWatched(date)}
				disabled={busy || !date}
				class="{button} bg-emerald-700 ring-emerald-500"
			>
				Save
			</button>
			{#if title.releaseDate && title.releaseDate <= today}
				<button
					type="button"
					onclick={() => markWatched(title.releaseDate ?? undefined)}
					disabled={busy}
					class="text-zinc-400 hover:text-white"
				>
					On release day ({friendlyDate(title.releaseDate)})
				</button>
			{/if}
		</div>
	{/if}

	<!-- Plays only while watched: MDBList adds plays to history ~15 s late, so an undone mark can briefly leave one. -->
	{#if title.type === 'movie' && watched && playList.length}
		<div class="mt-2 text-sm text-zinc-300">
			<button type="button" onclick={() => (showPlays = !showPlays)} class="hover:text-white">
				Watched {playList.length === 1 ? 'once' : `${playList.length} times`} · last {friendlyDate(
					playList[0].watchedAt
				)}
				<span class="text-zinc-500">{showPlays ? '▴' : '▾'}</span>
			</button>
			{#if showPlays}
				<ul class="mt-1 space-y-1">
					{#each playList as play (play.playId)}
						<li class="flex items-center gap-3 text-xs text-zinc-400">
							{new Date(play.watchedAt).toLocaleString('en-GB', {
								dateStyle: 'medium',
								timeStyle: 'short'
							})}
							<button
								type="button"
								onclick={() => removePlay(play)}
								disabled={busy}
								class="text-red-400 hover:text-red-300"
							>
								Remove
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
{:else}
	<p class="mt-3 text-xs text-zinc-500">Editing unavailable: {library.message}</p>
{/if}
