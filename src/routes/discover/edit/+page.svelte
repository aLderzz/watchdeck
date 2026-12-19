<script lang="ts">
	import ShelfEditor from '#lib/components/ShelfEditor.svelte';
	import type { PageProps } from './$types';

	/** Edit shelves (customisable Discover, 0.6.0); the editor itself is shared with Home. */
	let { data }: PageProps = $props();
</script>

<ShelfEditor page="discover" {data} />
