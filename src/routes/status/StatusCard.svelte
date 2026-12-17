<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ApiErrorKind } from '#lib/api-status.ts';

	type Props = {
		title: string;
		result: { ok: true } | { ok: false; kind: ApiErrorKind; message: string };
		children: Snippet;
	};

	let { title, result, children }: Props = $props();

	const hints: Record<ApiErrorKind, string> = {
		missing_key: 'Copy .env.example to .env, add your key, then restart the dev server.',
		unauthorized: 'Check the key in .env is correct and still active.',
		rate_limited: 'Daily request limit reached — it resets at midnight UTC.',
		network: 'Check your internet connection, or the service may be down.',
		http: 'The service returned an unexpected error. Try again shortly.'
	};
</script>

<section class="rounded-lg border border-zinc-800 bg-zinc-900 p-5">
	<header class="mb-4 flex items-center justify-between">
		<h2 class="text-lg font-semibold">{title}</h2>
		{#if result.ok}
			<span
				class="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400"
			>
				Connected
			</span>
		{:else}
			<span class="rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-400">
				{result.kind === 'missing_key' ? 'Not configured' : 'Error'}
			</span>
		{/if}
	</header>

	{#if result.ok}
		{@render children()}
	{:else}
		<p class="text-sm">{result.message}</p>
		<p class="mt-2 text-sm text-zinc-400">{hints[result.kind]}</p>
	{/if}
</section>
