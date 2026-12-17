<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A tap-to-toggle pill (Phase 12): replaces plain checkboxes for filters
	 * like "Hide watched", and doubles as a choice in a row of options.
	 */
	type Props = { pressed: boolean; onclick: () => void; children: Snippet };

	let { pressed, onclick, children }: Props = $props();
</script>

<button
	type="button"
	{onclick}
	aria-pressed={pressed}
	class="shrink-0 rounded-full px-3 py-1 text-sm whitespace-nowrap ring-1 transition {pressed
		? 'bg-zinc-100 text-zinc-900 ring-zinc-100'
		: 'bg-zinc-900 text-zinc-300 ring-zinc-700 hover:text-white'}"
>
	{@render children()}
</button>
