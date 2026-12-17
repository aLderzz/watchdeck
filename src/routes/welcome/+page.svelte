<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
</script>

<svelte:head>
	<title>Welcome · Watchdeck</title>
</svelte:head>

<section class="mx-auto max-w-md py-8 text-center">
	<h1 class="text-3xl font-bold tracking-tight">Watch<span class="text-red-500">deck</span></h1>
	<p class="mt-3 text-zinc-400">
		Your films and shows in one place: up next, calendar, watchlist, history and recommendations,
		from your own <a href="https://mdblist.com" class="underline hover:text-zinc-200">MDBList</a> account.
	</p>

	{#if !data.ready}
		<p
			class="mt-6 rounded-md border border-amber-900 bg-amber-950/40 px-3 py-2 text-sm text-amber-200"
		>
			This server isn’t set up for sign-in yet: <code>SESSION_SECRET</code> is missing from
			<code>.env</code>.
		</p>
	{:else}
		<div class="mt-8 space-y-4">
			<form
				method="POST"
				action="?/key"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update();
						busy = false;
					};
				}}
				class="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 text-left"
			>
				<label for="key" class="block text-sm font-medium">Your MDBList API key</label>
				<input
					id="key"
					name="key"
					type="password"
					autocomplete="off"
					required
					class="w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm focus:border-red-500 focus:outline-none"
				/>
				<input type="hidden" name="to" value={data.to} />
				<p class="text-xs text-zinc-500">
					Find it at mdblist.com › Preferences › API access. It’s stored encrypted in a cookie on
					this browser only, never on the server.
				</p>
				{#if form?.message}
					<p class="text-sm text-red-400">{form.message}</p>
				{/if}
				<button
					disabled={busy}
					class="w-full rounded-md bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-white disabled:opacity-60"
				>
					{busy ? 'Checking…' : 'Sign in with key'}
				</button>
			</form>
		</div>
	{/if}
</section>
