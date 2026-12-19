<script lang="ts">
	import ShelfEditor from '#lib/components/ShelfEditor.svelte';
	import type { PageProps } from './$types';

	/**
	 * Edit Home (customisable Home, 0.10.0): move, rename or remove Home's own
	 * sections, and add shelves from Discover. Same editor as Discover's.
	 */
	let { data }: PageProps = $props();
</script>

<ShelfEditor page="home" {data} />
