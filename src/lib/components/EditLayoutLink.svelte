<script lang="ts">
	import { resolve } from '$app/paths';
	import type { LayoutPage } from '#lib/shelves.ts';

	/**
	 * The "Edit shelves" button at the foot of Discover (0.6.0), shared with
	 * Home's "Edit Home" (0.10.0).
	 */
	type Props = { page: LayoutPage };
	let { page }: Props = $props();
	const href = $derived(page === 'home' ? resolve('/home/edit') : resolve('/discover/edit'));
</script>

<div class="mb-4 flex justify-center">
	<a
		{href}
		class="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm text-zinc-300 ring-1 ring-zinc-700 hover:text-white hover:ring-zinc-500"
	>
		<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2">
			<path d="M4 6h16M4 12h10M4 18h7" stroke-linecap="round" /><path
				d="M17 15l2 2 4-4"
				stroke-linecap="round"
				stroke-linejoin="round"
			/>
		</svg>
		{page === 'home' ? 'Edit Home' : 'Edit shelves'}
	</a>
</div>
