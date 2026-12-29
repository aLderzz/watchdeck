<script lang="ts">
	import type { Snippet } from 'svelte';

	/** One section of a page, on glass (black glass look): a heading and what's in it. */
	type Props = {
		title?: string;
		/** On the right of the heading, e.g. a link or a switch. */
		actions?: Snippet;
		children: Snippet;
		class?: string;
	};
	let { title, actions, children, class: extra = '' }: Props = $props();
</script>

<section class="mb-3 glass px-3.5 py-4 {extra}">
	{#if title}
		<div class="mb-3 flex items-center justify-between gap-3">
			<h2 class="min-w-0 truncate text-xl">{title}</h2>
			{@render actions?.()}
		</div>
	{/if}
	{@render children()}
</section>
