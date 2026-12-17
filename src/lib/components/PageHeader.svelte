<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		subtitle?: string;
		/** Keep the subtitle on phones too (when it carries real info, not a description). */
		keepSubtitle?: boolean;
		children?: Snippet;
	};

	let { title, subtitle, keepSubtitle = false, children }: Props = $props();
</script>

<!--
	Title row. On phones the description is hidden. Resyncing with MDBList lives
	in Settings (pull-to-reload phase), so there's no Refresh link here.
-->
<div class="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
	<div>
		<h1 class="text-2xl font-semibold">{title}</h1>
		{#if subtitle}<p class="mt-1 text-sm text-zinc-400 {keepSubtitle ? '' : 'hidden sm:block'}">
				{subtitle}
			</p>{/if}
	</div>
	<div class="flex items-center gap-3">
		{@render children?.()}
	</div>
</div>
