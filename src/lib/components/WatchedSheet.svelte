<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import type { SvelteSet } from 'svelte/reactivity';
	import { edit, removeWaiting, type ShowWatched } from '#lib/edit.ts';
	import { episodeCode } from '#lib/kodi.ts';
	import type { Episode, TitleDetails } from '#lib/server/tmdb.ts';
	import { showToast, trySave } from '#lib/toast.svelte.ts';
	import Chip from './Chip.svelte';

	/**
	 * "I've watched this": tick a whole show, everything up to a season, or
	 * just the newest episode, without ticking each one. The server works out
	 * the episodes, so this also works while the list can't be loaded.
	 */
	type Props = {
		title: TitleDetails;
		/** The show's episodes in order, or null when they couldn't be loaded. */
		episodes: Episode[] | null;
		/** Shared with the page's ticks; null when we don't know what you've watched. */
		watched: SvelteSet<string> | null;
		onclose: () => void;
	};
	let { title, episodes, watched, onclose }: Props = $props();

	const today = new Date().toISOString().slice(0, 10);
	const aired = $derived((episodes ?? []).filter((e) => e.airDate && e.airDate <= today));
	const seasons = $derived(
		title.seasons.filter((s) => !episodes || aired.some((e) => e.season === s.number))
	);

	let scope = $state<ShowWatched['scope']>('all');
	let picked = $state<number | null>(null);
	const season = $derived(picked ?? seasons[0]?.number ?? 1);
	let dates = $state<ShowWatched['dates']>('now');
	let busy = $state(false);

	const key = (e: Episode) => `${e.season}:${e.number}`;
	const latest = $derived(aired.at(-1));
	/** How many a choice would tick, or null when we can't tell. */
	function count(of: ShowWatched['scope']): number | null {
		if (!episodes || !watched) return null;
		const list =
			of === 'latest'
				? aired.slice(-1)
				: of === 'season'
					? aired.filter((e) => e.season <= season)
					: aired;
		return list.filter((e) => !watched.has(key(e))).length;
	}
	const describe = (n: number | null) =>
		n === null ? '' : n === 0 ? 'Already watched' : `${n} ${n === 1 ? 'episode' : 'episodes'}`;
	const total = $derived(count(scope));

	async function save() {
		if (busy) return;
		busy = true;
		const ticks = watched;
		const ok = await trySave(async () => {
			const change: ShowWatched = { action: 'show-watched', tmdbId: title.id, scope, dates };
			if (scope === 'season') change.season = season;
			const { waiting, waitingId, marked } = await edit(change);
			for (const e of marked ?? []) ticks?.add(`${e.season}:${e.number}`);
			const n = marked?.length ?? 0;
			if (!waiting && !n) return showToast('You’ve already watched those');
			showToast(
				waiting
					? `Saved, waiting for ${waiting}`
					: `${n} ${n === 1 ? 'episode' : 'episodes'} marked watched`,
				false,
				{
					label: 'Undo',
					run: () =>
						void trySave(async () => {
							if (waitingId) await removeWaiting(waitingId);
							else if (marked) {
								const undone = await edit({
									action: 'episodes-unwatched',
									tmdbId: title.id,
									episodes: marked
								});
								for (const e of marked) ticks?.delete(`${e.season}:${e.number}`);
								if (undone.waiting) return undone;
							}
							showToast('Undone');
						}).then(() => invalidateAll())
				}
			);
		});
		busy = false;
		if (!ok) return;
		onclose();
		// The badge, Drop show and Next up all follow from this.
		await invalidateAll();
	}

	const row = 'flex min-h-[54px] w-full items-center gap-3 border-t border-line text-left';
</script>

<svelte:window onkeydown={(e: KeyboardEvent) => e.key === 'Escape' && onclose()} />

{#snippet choice(value: ShowWatched['scope'], label: string, note: string)}
	<label class={row}>
		<input
			type="radio"
			name="scope"
			{value}
			bind:group={scope}
			class="h-5 w-5 shrink-0 accent-[var(--color-play)]"
		/>
		<span class="min-w-0 flex-1 text-[17px] font-semibold">{label}</span>
		<span class="shrink-0 text-sm text-ink-soft">{note}</span>
	</label>
{/snippet}

<button type="button" aria-label="Close" onclick={onclose} class="fixed inset-0 z-[55] bg-black/60"
></button>
<div
	role="dialog"
	aria-modal="true"
	aria-labelledby="watched-title"
	class="fixed inset-x-0 bottom-0 z-[56] rounded-t-2xl bg-panel px-5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-line sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-96 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:pt-5 sm:pb-5"
>
	<div class="mx-auto mb-4 h-1 w-10 rounded-full bg-raised sm:hidden"></div>
	<h2 id="watched-title" class="mb-3 text-xl">I’ve watched {title.title}</h2>

	{@render choice('all', 'The whole show so far', describe(count('all')))}
	{#if seasons.length > 1}
		{@render choice('season', 'Up to a season', scope === 'season' ? describe(total) : '')}
		{#if scope === 'season'}
			<div class="-mx-5 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 pt-1 pb-3">
				{#each seasons as s (s.number)}
					<Chip pressed={season === s.number} onclick={() => (picked = s.number)}>
						Season {s.number}
					</Chip>
				{/each}
			</div>
		{/if}
	{/if}
	{@render choice(
		'latest',
		'Just the latest episode',
		latest
			? count('latest') === 0
				? 'Already watched'
				: episodeCode(latest.season, latest.number)
			: ''
	)}

	<div class="flex items-center gap-2 border-t border-line pt-3">
		<span class="flex-1 text-[15px] text-ink-soft">Date watched</span>
		<Chip pressed={dates === 'now'} onclick={() => (dates = 'now')}>Today</Chip>
		<Chip pressed={dates === 'aired'} onclick={() => (dates = 'aired')}>When it aired</Chip>
	</div>

	<div class="mt-5 flex gap-2">
		<button
			type="button"
			onclick={onclose}
			class="min-h-12 flex-1 rounded-pic px-3 text-base ring-1 ring-line hover:bg-raised"
		>
			Cancel
		</button>
		<button
			type="button"
			onclick={save}
			disabled={busy || total === 0}
			class="min-h-12 flex-1 rounded-pic bg-selected px-3 text-base font-semibold text-selected-ink disabled:opacity-60"
		>
			{busy ? 'Saving…' : 'Mark watched'}
		</button>
	</div>
</div>
