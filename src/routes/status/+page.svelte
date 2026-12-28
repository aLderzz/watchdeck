<script lang="ts">
	import type { PageProps } from './$types';
	import StatusCard from './StatusCard.svelte';
	import UsageCard from './UsageCard.svelte';

	let { data }: PageProps = $props();

	function formatTime(iso: string | null): string {
		return iso ? new Date(iso).toLocaleString() : '—';
	}
</script>

<svelte:head>
	<title>Status · Watchdeck</title>
</svelte:head>

<h1 class="mb-1 text-4xl font-semibold">Connection status</h1>
<p class="mb-6 text-sm text-ink-soft">Checked {formatTime(data.checkedAt)}</p>

<div class="grid gap-4 md:grid-cols-2">
	{#if data.usage?.ok}
		<UsageCard usage={data.usage.data} />
	{/if}

	<StatusCard title={data.service} result={data.account}>
		{#if data.account.ok}
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				{#each data.account.data.rows as row (row.label)}
					<dt class="text-ink-soft">{row.label}</dt>
					<dd>{row.time ? formatTime(row.value) : (row.value ?? '—')}</dd>
				{/each}
			</dl>
		{/if}
	</StatusCard>

	<StatusCard title="TMDB" result={data.tmdb}>
		{#if data.tmdb.ok}
			{@const images = data.tmdb.data}
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt class="text-ink-soft">Image base URL</dt>
				<dd class="break-all">{images.secure_base_url}</dd>
				<dt class="text-ink-soft">Poster sizes</dt>
				<dd>{images.poster_sizes.join(', ')}</dd>
				<dt class="text-ink-soft">Backdrop sizes</dt>
				<dd>{images.backdrop_sizes.join(', ')}</dd>
			</dl>
		{/if}
	</StatusCard>
</div>
