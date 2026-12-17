<script lang="ts">
	import { onMount } from 'svelte';
	import type { StaleNotice } from '#lib/server/cache.ts';

	/**
	 * "Out of date" line (0.9.0): shown while some of the page comes from an
	 * older copy because the tracker refused to answer, e.g. MDBList's daily
	 * request limit is used up. Everything else keeps working from that copy.
	 */
	let { notice }: { notice: StaleNotice } = $props();

	// Format the time in the phone's own time zone, so only after the page has
	// loaded in the browser (the server's clock zone may differ).
	let mounted = $state(false);
	onMount(() => (mounted = true));

	const when = $derived.by(() => {
		const d = new Date(notice.since);
		const today = new Date().toDateString() === d.toDateString();
		const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
		return today
			? time
			: `${d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
	});
</script>

<p
	class="mb-6 flex items-start gap-2 rounded-lg bg-zinc-900 px-3 py-2 text-sm text-zinc-300 ring-1 ring-amber-700/50"
	role="status"
>
	<svg
		viewBox="0 0 24 24"
		class="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		aria-hidden="true"
	>
		<circle cx="12" cy="12" r="9" />
		<path d="M12 7v5l3 2" />
	</svg>
	<span>
		Out of date: showing your library {mounted ? `as of ${when}` : 'from earlier'}.
		{notice.message}
	</span>
</p>
