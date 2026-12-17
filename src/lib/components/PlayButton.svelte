<script lang="ts">
	import { page } from '$app/state';
	import { playOnKodi, type KodiSummary, type PlayTarget } from '#lib/kodi.ts';
	import { openKodiSetup } from '#lib/kodi-setup.svelte.ts';
	import { notePlay, np } from '#lib/nowplaying.svelte.ts';
	import { showToast } from '#lib/toast.svelte.ts';

	/**
	 * ▶ Play on Kodi. With more than one box, ▾ picks which one for this play.
	 *
	 * Play is the app's main feature, so since 0.9.5 it always shows: with no box
	 * saved in this browser, a tap opens the "Add your Kodi box" sheet instead of
	 * the button hiding itself. The round styles are filled red, as phones have
	 * no hover to show they're buttons.
	 */
	type Props = {
		target: PlayTarget;
		/** Button text (default "Play on <box>"); ignored for the round icon styles. */
		label?: string;
		variant?: 'button' | 'icon' | 'small';
		/** Button variant only: fill the width on phones (title pages). */
		wide?: boolean;
		/** Shown in the toast, e.g. "Breaking Bad S01E01". */
		what: string;
		/**
		 * Button variant only: not playable yet, e.g. "Airs Tue 3 Jan". Shows a
		 * greyed-out button with this text, so it's clear Play will come.
		 */
		unavailable?: string | null;
		/**
		 * Button variant only: on phones, once the button scrolls off the top, a
		 * slim Play bar stays above the tab bar (title and episode pages, 0.9.5).
		 */
		sticky?: boolean;
	};
	let {
		target,
		label,
		variant = 'button',
		what,
		wide = false,
		unavailable = null,
		sticky = false
	}: Props = $props();

	const kodi = $derived(page.data.kodi as KodiSummary | null | undefined);
	const devices = $derived(kodi?.devices ?? []);
	const defaultDevice = $derived(devices.find((d) => d.id === kodi?.defaultId) ?? devices[0]);
	const text = $derived(
		label ?? (defaultDevice ? `Play on ${defaultDevice.name}` : 'Play on Kodi')
	);

	let busy = $state(false);
	let picking = $state(false);

	async function start(deviceId?: string) {
		if (busy) return;
		picking = false;
		const id = deviceId ?? defaultDevice?.id;
		if (!id) {
			openKodiSetup();
			return;
		}
		busy = true;
		try {
			const name = await playOnKodi(target, id);
			showToast(`${what} sent to ${name}: POV is finding a source`);
			notePlay(id, what);
		} catch (err) {
			showToast(`Couldn't play: ${err instanceof Error ? err.message : String(err)}`, true);
		} finally {
			busy = false;
		}
	}

	// Sticky bar: watch the big button; once it has scrolled off the top of the
	// screen (not when it's still below, further down the page), show the bar.
	let anchor = $state<HTMLElement>();
	let offscreen = $state(false);
	$effect(() => {
		if (!sticky || !anchor) return;
		const observer = new IntersectionObserver(([entry]) => {
			offscreen = !entry.isIntersecting && entry.boundingClientRect.top < 0;
		});
		observer.observe(anchor);
		return () => observer.disconnect();
	});
	// Sits above the tab bar, and above the Now playing bar when that's showing.
	const barBottom = $derived(
		`calc(${np.playing || np.pending ? '9rem' : '4rem'} + env(safe-area-inset-bottom))`
	);
</script>

{#snippet icon(size: string)}
	<svg viewBox="0 0 16 16" aria-hidden="true" class="{size} fill-current">
		<path d="M4 2.5v11l9.5-5.5z" />
	</svg>
{/snippet}

{#if variant === 'icon'}
	<button
		type="button"
		onclick={() => start()}
		disabled={busy}
		aria-label="Play {what}{defaultDevice ? ` on ${defaultDevice.name}` : ''}"
		title={defaultDevice ? `Play on ${defaultDevice.name}` : 'Play on Kodi'}
		class="flex h-10 w-10 items-center justify-center rounded-full bg-red-600 text-white shadow-lg ring-1 shadow-black/40 ring-red-400/40 transition hover:bg-red-500 active:scale-95 {busy
			? 'animate-pulse'
			: ''}"
	>
		{@render icon('ml-0.5 h-4 w-4')}
	</button>
{:else if variant === 'small'}
	<button
		type="button"
		onclick={() => start()}
		disabled={busy}
		aria-label="Play {what}{defaultDevice ? ` on ${defaultDevice.name}` : ''}"
		title={defaultDevice ? `Play on ${defaultDevice.name}` : 'Play on Kodi'}
		class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition hover:bg-red-500 active:scale-95 {busy
			? 'animate-pulse'
			: ''}"
	>
		{@render icon('ml-0.5 h-3.5 w-3.5')}
	</button>
{:else if unavailable}
	<span
		class="{wide
			? 'flex w-full justify-center py-2.5 sm:inline-flex sm:w-auto sm:py-1.5'
			: 'inline-flex py-1.5'} cursor-default items-center gap-1.5 rounded-md bg-zinc-800 px-3 text-sm font-semibold text-zinc-400 ring-1 ring-zinc-700"
	>
		{@render icon('h-3.5 w-3.5 opacity-60')}
		{unavailable}
	</span>
{:else}
	<span
		bind:this={anchor}
		class="relative {wide ? 'flex w-full sm:inline-flex sm:w-auto' : 'inline-flex'}"
	>
		<button
			type="button"
			onclick={() => start()}
			disabled={busy}
			class="{wide
				? 'flex flex-1 justify-center py-3 text-base sm:inline-flex sm:flex-none sm:py-1.5 sm:text-sm'
				: 'inline-flex py-1.5 text-sm'} items-center gap-1.5 rounded-md bg-red-600 px-3 font-semibold text-white hover:bg-red-500 disabled:opacity-70 {devices.length >
			1
				? 'rounded-r-none'
				: ''}"
		>
			{#if busy}Sending…{:else}{@render icon(wide ? 'h-4 w-4 sm:h-3.5 sm:w-3.5' : 'h-3.5 w-3.5')}
				{text}{/if}
		</button>
		{#if devices.length > 1}
			<button
				type="button"
				onclick={() => (picking = !picking)}
				aria-label="Choose Kodi box"
				aria-expanded={picking}
				class="rounded-r-md border-l border-red-800 bg-red-600 px-2.5 text-sm text-white hover:bg-red-500"
			>
				▾
			</button>
			{#if picking}
				<span
					class="absolute top-full left-0 z-20 mt-1 min-w-40 overflow-hidden rounded-md bg-zinc-900 py-1 text-sm shadow-lg ring-1 ring-zinc-700"
				>
					{#each devices as d (d.id)}
						<button
							type="button"
							onclick={() => start(d.id)}
							class="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-zinc-800"
						>
							{@render icon('h-3 w-3')}
							{d.name}
						</button>
					{/each}
				</span>
			{/if}
		{/if}
	</span>

	{#if sticky}
		{#if offscreen}
			<div
				class="fixed inset-x-0 z-20 px-3 pb-2 sm:hidden"
				style:bottom={barBottom}
				role="region"
				aria-label="Play"
			>
				<button
					type="button"
					onclick={() => start()}
					disabled={busy}
					class="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 py-3 text-base font-semibold text-white shadow-xl ring-1 shadow-black/50 ring-red-400/40 active:bg-red-500 disabled:opacity-70"
				>
					{#if busy}Sending…{:else}{@render icon('h-4 w-4')} {text}{/if}
				</button>
			</div>
		{/if}
	{/if}
{/if}
