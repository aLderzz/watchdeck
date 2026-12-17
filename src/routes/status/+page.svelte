<script lang="ts">
	import type { PageProps } from './$types';
	import StatusCard from './StatusCard.svelte';

	let { data }: PageProps = $props();

	function formatTime(iso: string | null): string {
		return iso ? new Date(iso).toLocaleString() : '—';
	}
</script>

<svelte:head>
	<title>Status · Watchdeck</title>
</svelte:head>

<h1 class="mb-1 text-2xl font-semibold">Connection status</h1>
<p class="mb-6 text-sm text-zinc-400">Checked {formatTime(data.checkedAt)}</p>

<div class="grid gap-4 md:grid-cols-2">
	<StatusCard title="MDBList" result={data.mdblist}>
		{#if data.mdblist.ok}
			{@const { user, rateLimit } = data.mdblist.data}
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt class="text-zinc-400">Account</dt>
				<dd>{user.username}</dd>
				<dt class="text-zinc-400">Plan</dt>
				<dd>{user.plan}{user.is_supporter ? ' (supporter)' : ''}</dd>
				<dt class="text-zinc-400">Daily limit</dt>
				<dd>{rateLimit.limit ?? '—'}</dd>
				<dt class="text-zinc-400">Remaining today</dt>
				<dd>{rateLimit.remaining ?? '—'}</dd>
				<dt class="text-zinc-400">Resets</dt>
				<dd>{formatTime(rateLimit.resetsAt)}</dd>
				<dt class="text-zinc-400">Lists allowed</dt>
				<dd>{user.limits?.lists ?? '—'} ({user.limits?.lists_items ?? '—'} items)</dd>
			</dl>
		{/if}
	</StatusCard>

	<StatusCard title="TMDB" result={data.tmdb}>
		{#if data.tmdb.ok}
			{@const images = data.tmdb.data}
			<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
				<dt class="text-zinc-400">Image base URL</dt>
				<dd class="break-all">{images.secure_base_url}</dd>
				<dt class="text-zinc-400">Poster sizes</dt>
				<dd>{images.poster_sizes.join(', ')}</dd>
				<dt class="text-zinc-400">Backdrop sizes</dt>
				<dd>{images.backdrop_sizes.join(', ')}</dd>
			</dl>
		{/if}
	</StatusCard>
</div>
