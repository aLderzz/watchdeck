<script lang="ts">
	import { resolve } from '$app/paths';
	import { kodiSetup } from '#lib/kodi-setup.svelte.ts';

	/**
	 * Shown when Play is tapped with no Kodi box saved in this browser (0.9.5).
	 * Boxes live in a cookie, so each phone or browser adds its own; the Kodi
	 * add-on's copy of Watchdeck fills in its own box, the dev server doesn't.
	 */
	const close = () => (kodiSetup.open = false);
</script>

<svelte:window onkeydown={(e: KeyboardEvent) => e.key === 'Escape' && close()} />

{#if kodiSetup.open}
	<button type="button" aria-label="Close" onclick={close} class="fixed inset-0 z-[55] bg-black/60"
	></button>
	<div
		role="dialog"
		aria-modal="true"
		aria-labelledby="kodi-setup-title"
		class="fixed inset-x-0 bottom-0 z-[56] rounded-t-2xl bg-zinc-900 px-5 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl ring-1 ring-zinc-700 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-96 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:pt-5 sm:pb-5"
	>
		<div class="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-700 sm:hidden"></div>
		<div class="flex items-center gap-3">
			<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600">
				<svg viewBox="0 0 16 16" aria-hidden="true" class="h-4 w-4 fill-white">
					<path d="M4 2.5v11l9.5-5.5z" />
				</svg>
			</span>
			<h2 id="kodi-setup-title" class="text-lg font-semibold">Add your Kodi box</h2>
		</div>
		<p class="mt-3 text-sm text-zinc-300">
			Play starts films and episodes in POV on your Kodi box. Add the box in Settings once and every
			Play button works.
		</p>
		<p class="mt-2 text-xs text-zinc-500">
			Boxes are saved in this browser, so add it on each phone or browser you use.
		</p>
		<div class="mt-5 flex gap-2">
			<button
				type="button"
				onclick={close}
				class="flex-1 rounded-md px-3 py-2.5 text-sm ring-1 ring-zinc-600 hover:bg-zinc-800"
			>
				Not now
			</button>
			<a
				href="{resolve('/settings')}#kodi"
				onclick={close}
				class="flex flex-1 justify-center rounded-md bg-red-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-500"
			>
				Open Settings
			</a>
		</div>
	</div>
{/if}
