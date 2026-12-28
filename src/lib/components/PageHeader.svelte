<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { headerTitle } from '#lib/page-title.ts';

	type Props = {
		title: string;
		subtitle?: string;
		/** Keep the subtitle on phones too (when it carries real info, not a description). */
		keepSubtitle?: boolean;
		children?: Snippet;
	};

	// On phones the main pages' names are in the header (TV guide look).
	const inHeader = $derived(headerTitle(page.url.pathname) !== null);

	let { title, subtitle, keepSubtitle = false, children }: Props = $props();
</script>

<!--
	Title row. On phones the description is hidden. Resyncing with MDBList lives
	in Settings (pull-to-reload phase), so there's no Refresh link here.
-->
<div
	class="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 {inHeader &&
	!children &&
	!keepSubtitle
		? 'max-sm:hidden'
		: ''}"
>
	<div>
		<h1 class="text-4xl {inHeader ? 'max-sm:hidden' : ''}">{title}</h1>
		{#if subtitle}<p class="mt-1 text-sm text-ink-soft {keepSubtitle ? '' : 'hidden sm:block'}">
				{subtitle}
			</p>{/if}
	</div>
	<div class="flex items-center gap-3">
		{@render children?.()}
	</div>
</div>
