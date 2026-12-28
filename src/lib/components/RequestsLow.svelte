<script lang="ts">
	import { resolve } from '$app/paths';
	import type { RequestBudget } from '#lib/server/providers/provider.ts';

	/**
	 * "Requests running low" line on Home (0.9.7). MDBList allows 1,000
	 * requests a day; below 200, ratings already pause to keep the rest for
	 * your library, so it's worth knowing before the limit runs out and the
	 * app goes "Out of date". Links to Status, which shows what spent them.
	 */
	let { budget }: { budget: RequestBudget } = $props();
</script>

<a
	href={resolve('/status')}
	class="mb-6 flex items-start gap-2 rounded-lg bg-panel px-3 py-2 text-sm text-ink ring-1 ring-line"
>
	<svg
		viewBox="0 0 24 24"
		class="mt-0.5 h-4 w-4 shrink-0 text-danger"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M12 3 2 21h20L12 3Z" />
		<path d="M12 10v4M12 17.5v.01" />
	</svg>
	<span>
		MDBList requests running low: {budget.remaining.toLocaleString()} of
		{budget.limit.toLocaleString()} left today. Ratings are paused until midnight UTC.
		<span class="underline">See usage</span>
	</span>
</a>
