<script lang="ts">
	import { page } from '$app/state';
	import { playOnKodi, type KodiSummary, type PlayTarget } from '#lib/kodi.ts';
	import { notePlay } from '#lib/nowplaying.svelte.ts';
	import { showToast } from '#lib/toast.svelte.ts';

	/**
	 * ▶ Play on Kodi. Hidden until a Kodi box is added in Settings. With more
	 * than one box, ▾ picks which one for this play.
	 */
	type Props = {
		target: PlayTarget;
		/** Button text (default "Play on <box>"); ignored for the round icon style. */
		label?: string;
		variant?: 'button' | 'icon' | 'small';
		/** Button variant only: fill the width on phones (title pages). */
		wide?: boolean;
		/** Shown in the toast, e.g. "Breaking Bad S01E01". */
		what: string;
	};
	let { target, label, variant = 'button', what, wide = false }: Props = $props();

	const kodi = $derived(page.data.kodi as KodiSummary | null | undefined);
	const devices = $derived(kodi?.devices ?? []);
	const defaultDevice = $derived(devices.find((d) => d.id === kodi?.defaultId) ?? devices[0]);

	let busy = $state(false);
	let picking = $state(false);

	async function start(deviceId?: string) {
		if (busy) return;
		picking = false;
		busy = true;
		try {
			const id = deviceId ?? defaultDevice?.id;
			const name = await playOnKodi(target, id);
			showToast(`${what} sent to ${name}: POV is finding a source`);
			if (id) notePlay(id, what);
		} catch (err) {
			showToast(`Couldn't play: ${err instanceof Error ? err.message : String(err)}`, true);
		} finally {
			busy = false;
		}
	}
</script>

{#snippet icon(size: string)}
	<svg viewBox="0 0 16 16" aria-hidden="true" class="{size} fill-current">
		<path d="M4 2.5v11l9.5-5.5z" />
	</svg>
{/snippet}

{#if defaultDevice}
	{#if variant === 'icon'}
		<button
			type="button"
			onclick={() => start()}
			disabled={busy}
			aria-label="Play {what} on {defaultDevice.name}"
			title="Play on {defaultDevice.name}"
			class="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-xs ring-1 ring-zinc-600 transition hover:bg-red-600 hover:ring-red-500 {busy
				? 'animate-pulse'
				: ''}"
		>
			{@render icon('h-3.5 w-3.5')}
		</button>
	{:else if variant === 'small'}
		<button
			type="button"
			onclick={() => start()}
			disabled={busy}
			aria-label="Play {what} on {defaultDevice.name}"
			title="Play on {defaultDevice.name}"
			class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] text-zinc-400 ring-1 ring-zinc-700 transition hover:bg-red-600 hover:text-white hover:ring-red-500 {busy
				? 'animate-pulse'
				: ''}"
		>
			{@render icon('h-3 w-3')}
		</button>
	{:else}
		<span class="relative {wide ? 'flex w-full sm:inline-flex sm:w-auto' : 'inline-flex'}">
			<button
				type="button"
				onclick={() => start()}
				disabled={busy}
				class="{wide
					? 'flex flex-1 justify-center py-2.5 sm:inline-flex sm:flex-none sm:py-1.5'
					: 'inline-flex py-1.5'} items-center gap-1.5 rounded-md bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-70 {devices.length >
				1
					? 'rounded-r-none'
					: ''}"
			>
				{#if busy}Sending…{:else}{@render icon('h-3.5 w-3.5')}
					{label ?? `Play on ${defaultDevice.name}`}{/if}
			</button>
			{#if devices.length > 1}
				<button
					type="button"
					onclick={() => (picking = !picking)}
					aria-label="Choose Kodi box"
					aria-expanded={picking}
					class="rounded-r-md border-l border-red-800 bg-red-600 px-2 text-sm text-white hover:bg-red-500"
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
	{/if}
{/if}
