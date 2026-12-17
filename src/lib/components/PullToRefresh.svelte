<script lang="ts">
	import { quick } from '#lib/quick.svelte.ts';

	/**
	 * Pull down at the top of a page to reload the app (Phase 11; since the
	 * pull-to-reload phase it reloads the page instead of resyncing MDBList).
	 * A full reload picks up new app code as well as fresh pages, which a data
	 * refresh alone can't. Since 0.9.0 it also runs the change check first
	 * (one tracker request), so anything that changed in your library shows
	 * straight away; it never refetches everything (that's Settings › Resync,
	 * so it can't happen by accident). Touch screens only; the browser's own
	 * pull-to-reload is turned off in layout.css so the two don't clash.
	 */

	const THRESHOLD = 70;
	let startY: number | null = null;
	let startX = 0;
	let pull = $state(0);
	let refreshing = $state(false);

	function onStart(e: TouchEvent) {
		if (refreshing || quick.item || window.scrollY > 0 || e.touches.length !== 1) return;
		// Not while a full-screen layer (trailer, menu) is open.
		if (document.querySelector('[aria-modal="true"]')) return;
		startY = e.touches[0].clientY;
		startX = e.touches[0].clientX;
	}

	function onMove(e: TouchEvent) {
		if (startY === null) return;
		const dy = e.touches[0].clientY - startY;
		const dx = Math.abs(e.touches[0].clientX - startX);
		// Sideways swipes (poster rows) and upward scrolls aren't pulls.
		if (dy <= 0 || dx > dy || window.scrollY > 0) {
			pull = 0;
			if (dx > 10 || dy < 0) startY = null;
			return;
		}
		pull = Math.min(dy * 0.5, 110);
	}

	function onEnd() {
		if (startY === null) return;
		startY = null;
		const go = pull >= THRESHOLD;
		pull = 0;
		if (!go) return;
		refreshing = true;
		navigator.vibrate?.(10);
		// Ask what changed (at most 4 s, so a slow tracker can't hold the reload up),
		// then reload. The spinner stays until the new page replaces this one.
		void fetch('/api/library/check', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: '{}',
			signal: AbortSignal.timeout(4_000)
		})
			.catch(() => {})
			.finally(() => location.reload());
	}
</script>

<svelte:window
	ontouchstart={onStart}
	ontouchmove={onMove}
	ontouchend={onEnd}
	ontouchcancel={onEnd}
/>

{#if pull > 0 || refreshing}
	<div
		class="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center"
		style="transform: translateY({refreshing ? 64 : pull}px)"
		aria-live="polite"
	>
		<div
			class="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-800 shadow-lg ring-1 ring-zinc-700"
		>
			<svg
				viewBox="0 0 24 24"
				aria-hidden="true"
				class="h-5 w-5 fill-none stroke-current stroke-2 {refreshing
					? 'animate-spin text-red-500'
					: pull >= THRESHOLD
						? 'text-red-500'
						: 'text-zinc-400'}"
				style={refreshing ? '' : `transform: rotate(${pull * 3}deg)`}
				stroke-linecap="round"
			>
				<path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4" />
			</svg>
			<span class="sr-only">{refreshing ? 'Reloading' : 'Pull to reload'}</span>
		</div>
	</div>
{/if}
