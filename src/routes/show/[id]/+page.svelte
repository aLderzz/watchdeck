<script lang="ts">
	import TitlePage from '#lib/components/TitlePage.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<TitlePage
	title={data.title}
	ratings={data.ratings}
	library={data.library}
	plays={data.plays}
	show={data.show}
/>
