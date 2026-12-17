<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { edit } from '#lib/edit.ts';
	import { playOnKodi, type KodiSummary, type PlayTarget } from '#lib/kodi.ts';
	import { openKodiSetup } from '#lib/kodi-setup.svelte.ts';
	import { notePlay } from '#lib/nowplaying.svelte.ts';
	import { quick } from '#lib/quick.svelte.ts';
	import { tmdbImage } from '#lib/tmdb-image.ts';
	import { showToast, trySave } from '#lib/toast.svelte.ts';
	import TrailerPlayer from './TrailerPlayer.svelte';

	/** The poster quick menu: one sheet for the whole app, opened by openQuick(). */

	type Details = {
		trailerUrl: string | null;
		releaseDate: string | null;
		onWatchlist: boolean | null;
		watched: boolean | null;
	};

	const item = $derived(quick.item);
	let details = $state<Details | null>(null);
	let busy = $state(false);
	let trailer = $state<{ url: string; title: string } | null>(null);

	const kodi = $derived(page.data.kodi as KodiSummary | null | undefined);
	const device = $derived(
		kodi?.devices.find((d) => d.id === kodi.defaultId) ?? kodi?.devices[0] ?? null
	);
	const today = new Date().toISOString().slice(0, 10);
	const released = $derived(!!details?.releaseDate && details.releaseDate <= today);

	// Load the trailer and watch state each time the sheet opens.
	$effect(() => {
		const current = item;
		details = null;
		if (!current) return;
		const controller = new AbortController();
		fetch(`/api/title?type=${current.type}&id=${current.id}`, { signal: controller.signal })
			.then((r) => (r.ok ? (r.json() as Promise<Details>) : null))
			.then((d) => {
				if (quick.item === current) details = d;
			})
			.catch(() => {});
		return () => controller.abort();
	});

	const close = () => (quick.item = null);

	async function play() {
		if (!item || busy) return;
		if (!device) {
			close();
			openKodiSetup();
			return;
		}
		busy = true;
		const target: PlayTarget =
			item.type === 'movie'
				? { type: 'movie', tmdbId: item.id }
				: { type: 'show', tmdbId: item.id };
		const what = item.type === 'movie' ? item.title : `${item.title} (next episode)`;
		try {
			const name = await playOnKodi(target, device.id);
			showToast(`${what} sent to ${name}: POV is finding a source`);
			notePlay(device.id, what);
			close();
		} catch (err) {
			showToast(`Couldn't play: ${err instanceof Error ? err.message : String(err)}`, true);
		} finally {
			busy = false;
		}
	}

	async function toggleWatchlist() {
		if (!item || !details || busy) return;
		busy = true;
		const adding = !details.onWatchlist;
		const { type, id, title } = item;
		const ok = await trySave(
			() => edit({ action: adding ? 'watchlist-add' : 'watchlist-remove', type, tmdbId: id }),
			adding ? `Added ${title} to your watchlist` : `Removed ${title} from your watchlist`
		);
		busy = false;
		if (ok) {
			close();
			void invalidateAll();
		}
	}

	async function markWatched() {
		if (!item || busy) return;
		busy = true;
		const { id, title } = item;
		const ok = await trySave(
			() => edit({ action: 'movie-watched', tmdbId: id }),
			`${title} marked watched`
		);
		busy = false;
		if (ok) {
			close();
			void invalidateAll();
		}
	}

	function openTrailer() {
		if (!item || !details?.trailerUrl) return;
		trailer = { url: details.trailerUrl, title: item.title };
		close();
	}

	const href = $derived(
		item
			? item.type === 'movie'
				? resolve('/movie/[id]', { id: String(item.id) })
				: resolve('/show/[id]', { id: String(item.id) })
			: null
	);
	const row =
		'flex w-full items-center gap-3 px-5 py-3.5 text-left text-[15px] hover:bg-zinc-800 active:bg-zinc-800 disabled:opacity-50';
</script>

<svelte:window onkeydown={(e: KeyboardEvent) => e.key === 'Escape' && close()} />

{#if item}
	<button
		type="button"
		aria-label="Close menu"
		onclick={close}
		class="fixed inset-0 z-[55] bg-black/60"
	></button>
	<div
		role="dialog"
		aria-modal="true"
		aria-label="{item.title} actions"
		class="fixed inset-x-0 bottom-0 z-[56] rounded-t-2xl bg-zinc-900 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-zinc-700 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-96 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:pb-2"
	>
		<div class="mx-auto mt-2 h-1 w-10 rounded-full bg-zinc-700 sm:hidden"></div>
		<div class="flex items-center gap-3 border-b border-zinc-800 px-5 py-3">
			<div class="h-16 w-11 shrink-0 overflow-hidden rounded bg-zinc-800">
				{#if item.posterPath}
					<img src={tmdbImage(item.posterPath, 'w92')} alt="" class="h-full w-full object-cover" />
				{/if}
			</div>
			<div class="min-w-0">
				<p class="truncate font-semibold">{item.title}</p>
				<p class="text-xs text-zinc-400">
					{item.year ?? '—'} · {item.type === 'movie' ? 'Movie' : 'Show'}{details?.watched
						? ' · ✓ Watched'
						: ''}
				</p>
			</div>
		</div>

		{#if !details}
			<p class="px-5 py-6 text-center text-sm text-zinc-500">Loading…</p>
		{:else}
			<!-- Play shows with no box too (0.9.5): it opens the "Add your Kodi box" sheet. -->
			{#if released}
				<button type="button" onclick={play} disabled={busy} class={row}>
					<span class="flex w-5 justify-center text-red-500">
						<svg viewBox="0 0 16 16" aria-hidden="true" class="h-3.5 w-3.5 fill-current">
							<path d="M4 2.5v11l9.5-5.5z" />
						</svg>
					</span>
					{item.type === 'movie' ? 'Play' : 'Play next episode'} on {device?.name ?? 'Kodi'}
				</button>
			{/if}
			{#if details.trailerUrl}
				<button type="button" onclick={openTrailer} class={row}>
					<span class="w-5 text-center text-zinc-400">🎬</span> Watch trailer
				</button>
			{/if}
			{#if details.onWatchlist !== null}
				<button type="button" onclick={toggleWatchlist} disabled={busy} class={row}>
					<span class="w-5 text-center text-sky-400">{details.onWatchlist ? '✓' : '＋'}</span>
					{details.onWatchlist ? 'Remove from watchlist' : 'Add to watchlist'}
				</button>
			{/if}
			{#if item.type === 'movie' && released && details.watched === false}
				<button type="button" onclick={markWatched} disabled={busy} class={row}>
					<span class="w-5 text-center text-emerald-400">✓</span> Mark watched
				</button>
			{/if}
			{#if href}
				<a {href} onclick={close} class={row}>
					<span class="w-5 text-center text-zinc-400">ⓘ</span> Details
				</a>
			{/if}
		{/if}
	</div>
{/if}

{#if trailer}
	<TrailerPlayer url={trailer.url} title={trailer.title} onclose={() => (trailer = null)} />
{/if}
