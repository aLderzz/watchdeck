<script lang="ts">
	import { enhance } from '$app/forms';
	import type { CheckResult } from '#lib/server/providers/trakt/device.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);

	// Trakt integration: "Sign in with Trakt" shows a code to enter on Trakt,
	// then asks the server every few seconds whether it has been approved.
	let traktBusy = $state(false);
	let traktStatus = $state<string | null>(null);
	// Signed in and waiting for Home: show a spinner beside the message (0.5.0).
	let traktDone = $state(false);
	const traktCode = $derived(form && 'code' in form ? form.code : null);

	$effect(() => {
		if (!traktCode) return;
		let stopped = false;
		let timer: ReturnType<typeof setTimeout>;
		traktStatus = 'Waiting for you to approve on Trakt…';

		async function check() {
			try {
				const res = await fetch('/welcome/trakt', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: '{}'
				});
				const result = (await res.json()) as CheckResult;
				if (stopped) return;
				if (result.state === 'done') {
					traktDone = true;
					// The first load fetches the whole Trakt library and a TMDB poster for
					// every title (cached after that), so it can sit here a while. Say so,
					// rather than look stuck (found in phone testing).
					traktStatus =
						'Signed in. Loading your library… The first time can take a minute while Watchdeck fetches your posters.';
					// A full load, so every page picks up the new account.
					window.location.href = result.to;
					return;
				}
				if (result.state === 'failed') {
					traktStatus = result.message;
					return;
				}
				timer = setTimeout(() => void check(), Math.max(1000, result.retryIn));
			} catch {
				// Lost the connection for a moment: try again shortly.
				if (!stopped) timer = setTimeout(() => void check(), 5000);
			}
		}
		timer = setTimeout(() => void check(), traktCode.interval * 1000);
		return () => {
			stopped = true;
			clearTimeout(timer);
		};
	});
</script>

<svelte:head>
	<title>Welcome · Watchdeck</title>
</svelte:head>

<section class="mx-auto max-w-md py-8 text-center">
	<h1 class="text-3xl font-bold">Watch<span class="text-danger">deck</span></h1>
	<p class="mt-3 text-ink-soft">
		Your films and shows in one place: up next, calendar, watchlist, history and recommendations,
		from your own <a href="https://trakt.tv" class="underline hover:text-ink">Trakt</a> or
		<a href="https://mdblist.com" class="underline hover:text-ink">MDBList</a> account.
	</p>

	{#if !data.ready}
		<p class="mt-6 rounded-md border border-line bg-peach px-3 py-2 text-sm text-ink">
			This server isn’t set up for sign-in yet: <code>SESSION_SECRET</code> is missing from
			<code>.env</code>.
		</p>
	{:else}
		<div class="mt-8 space-y-4">
			<div class="space-y-3 rounded-lg border border-line bg-panel p-4 text-left">
				{#if traktCode}
					<!-- eslint-disable svelte/no-navigation-without-resolve -- external Trakt link -->
					<p class="text-sm">
						Go to
						<a
							href={traktCode.verificationUrl}
							target="_blank"
							rel="noopener noreferrer"
							class="font-medium break-all text-danger underline"
						>
							{traktCode.verificationUrl}
						</a>
						on any phone or computer and enter this code:
					</p>
					<p class="text-center font-mono text-3xl font-bold tracking-[0.2em] select-all">
						{traktCode.userCode}
					</p>
					<a
						href={traktCode.verificationUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="block w-full rounded-md bg-pink px-4 py-2 text-center text-sm font-semibold text-ink hover:bg-pink/85"
					>
						Open Trakt
					</a>
					<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{#if traktStatus}
						<p
							class="flex items-start justify-center gap-2 text-center text-sm text-ink-soft"
							aria-live="polite"
						>
							{#if traktDone}
								<svg
									viewBox="0 0 24 24"
									class="mt-0.5 h-4 w-4 shrink-0 animate-spin text-danger"
									fill="none"
									aria-hidden="true"
								>
									<circle
										cx="12"
										cy="12"
										r="9"
										stroke="currentColor"
										stroke-opacity="0.25"
										stroke-width="3"
									/>
									<path
										d="M21 12a9 9 0 0 0-9-9"
										stroke="currentColor"
										stroke-width="3"
										stroke-linecap="round"
									/>
								</svg>
							{/if}
							<span>{traktStatus}</span>
						</p>
					{/if}
				{/if}
				<form
					method="POST"
					action="?/trakt"
					use:enhance={() => {
						traktBusy = true;
						traktStatus = null;
						return async ({ update }) => {
							await update({ reset: false });
							traktBusy = false;
						};
					}}
					class="space-y-3"
				>
					<input type="hidden" name="to" value={data.to} />
					{#if form && 'trakt' in form && form.message}
						<p class="text-sm text-danger">{form.message}</p>
					{/if}
					<button
						disabled={traktBusy}
						class="w-full rounded-md px-4 py-2 text-sm font-semibold disabled:opacity-60 {traktCode
							? 'border border-line text-ink hover:bg-raised'
							: 'bg-pink text-ink hover:bg-pink/85'}"
					>
						{traktBusy ? 'Asking Trakt…' : traktCode ? 'Get a new code' : 'Sign in with Trakt'}
					</button>
					<details open={!data.traktBuiltIn} class="text-sm">
						<summary class="cursor-pointer text-ink-soft">Use your own Trakt app</summary>
						<label for="clientId" class="mt-2 block text-xs text-ink-soft">
							Client ID (trakt.tv › Settings › Your API Apps)
						</label>
						<input
							id="clientId"
							name="clientId"
							autocomplete="off"
							spellcheck="false"
							class="mt-1 w-full rounded-md border border-line bg-page px-3 py-2 font-mono text-xs focus:border-ink focus:outline-none"
						/>
					</details>
					<p class="text-xs text-ink-soft">
						Your Trakt sign-in is saved encrypted on this Watchdeck server, not in the browser.
						Signing out cancels it.
					</p>
				</form>
			</div>

			<p class="text-xs tracking-wide text-ink-soft uppercase">or</p>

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
				class="space-y-2 rounded-lg border border-line bg-panel p-4 text-left"
			>
				<label for="key" class="block text-sm font-medium">Your MDBList API key</label>
				<input
					id="key"
					name="key"
					type="password"
					autocomplete="off"
					required
					class="w-full rounded-md border border-line bg-page px-3 py-2 text-sm focus:border-ink focus:outline-none"
				/>
				<input type="hidden" name="to" value={data.to} />
				<p class="text-xs text-ink-soft">
					Find it at mdblist.com › Preferences › API access. It’s stored encrypted in a cookie on
					this browser only, never on the server.
				</p>
				{#if form?.message && !('trakt' in form)}
					<p class="text-sm text-danger">{form.message}</p>
				{/if}
				<button
					disabled={busy}
					class="w-full rounded-md bg-night px-4 py-2 text-sm font-semibold text-white hover:bg-night/90 disabled:opacity-60"
				>
					{busy ? 'Checking…' : 'Sign in with key'}
				</button>
			</form>
		</div>
	{/if}
</section>
