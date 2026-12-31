<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { resolve } from '$app/paths';
	import Chip from '#lib/components/Chip.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const user = $derived(data.user);
	const kodi = $derived(data.kodi);

	/** Which Kodi form is open: a device id, 'new', or none. */
	let editing = $state<string | null>(null);
	let busy = $state(false);
	let spoilerForm = $state<HTMLFormElement>();
	let watchForm = $state<HTMLFormElement>();
	const watchCheck = $derived(data.watchCheck);
	const checkingMine = $derived(!!watchCheck?.on?.you);

	const RESULTS = {
		checking: 'Checking',
		recorded: 'Already recorded',
		added: 'Was missed, added',
		skipped: 'Couldn’t be matched'
	};

	const editingDevice = $derived(kodi.devices.find((d) => d.id === editing));

	// Keep the form open if saving failed validation; close it once saved.
	const submit: SubmitFunction = () => {
		busy = true;
		return async ({ result, update }) => {
			await update({ reset: false });
			busy = false;
			if (result.type === 'success' && editing) editing = null;
		};
	};

	const field =
		'w-full rounded-pic border border-line bg-page px-3 py-1.5 text-sm focus:border-ink focus:outline-none';
	const smallButton = 'rounded-pic px-2 py-1 text-xs ring-1 ring-line hover:bg-raised';
</script>

<svelte:head>
	<title>Settings · Watchdeck</title>
</svelte:head>

<h1 class="text-[27px] max-sm:hidden">Settings</h1>

<section class="max-w-lg space-y-3 sm:mt-6">
	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Account</h2>
		<p class="mt-2">
			Signed in to {user?.service} as <strong>{user?.name}</strong>
		</p>
		<form method="POST" action="?/signout" class="mt-3">
			<button class="rounded-pic border border-line px-3 py-1.5 text-sm hover:bg-raised">
				Sign out
			</button>
		</form>
	</div>

	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Library</h2>
		<p class="mt-2 text-sm text-ink-soft">
			Changes you make here show straight away, and Watchdeck checks {user?.service} for others every
			few minutes. Resync only if something still looks out of date: it fetches your whole library again.
		</p>
		<form method="POST" action="?/resync" use:enhance={submit} class="mt-3">
			<button
				disabled={busy}
				class="rounded-pic border border-line px-3 py-1.5 text-sm hover:bg-raised disabled:opacity-60"
			>
				Resync with {user?.service}
			</button>
		</form>
		{#if form?.section === 'sync'}
			<p class="mt-2 text-sm {form.ok ? 'text-ink' : 'text-danger'}">{form.message}</p>
		{/if}
	</div>

	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Streaming region</h2>
		<p class="mt-2 text-sm text-ink-soft">
			Used for where to watch, age ratings, and the Top 10 charts.
		</p>
		{#if data.regions.ok}
			<form method="POST" action="?/region" use:enhance class="mt-3 flex gap-2">
				<select
					name="region"
					value={user?.region}
					aria-label="Streaming region"
					class="min-w-0 flex-1 rounded-pic border border-line bg-panel px-3 py-1.5 text-sm"
				>
					{#each data.regions.data as r (r.code)}
						<option value={r.code}>{r.name}</option>
					{/each}
				</select>
				<button
					class="rounded-pic bg-raised px-3 py-1.5 text-sm font-semibold text-ink ring-1 ring-line hover:bg-selected"
				>
					Save
				</button>
			</form>
		{:else}
			<p class="mt-2 text-sm text-danger">
				Couldn’t load the list of countries: {data.regions.message}
			</p>
		{/if}
		{#if form?.section === 'region'}
			<p class="mt-2 text-sm {form.ok ? 'text-ink' : 'text-danger'}">{form.message}</p>
		{/if}
	</div>

	<div id="kodi" class="scroll-mt-20 glass px-3.5 py-4">
		<h2 class="text-xl">Kodi</h2>
		<p class="mt-2 text-sm text-ink-soft">
			Adds Play buttons that start films and episodes in POV on your Kodi box. In Kodi, turn on
			Settings › Services › Control › <em>Allow remote control via HTTP</em> and set a username and password.
			Logins are stored encrypted in a cookie on this browser only.
		</p>

		{#if kodi.devices.length}
			<ul class="mt-3 divide-y divide-line rounded-pic ring-1 ring-line">
				{#each kodi.devices as d (d.id)}
					<li class="flex flex-wrap items-center gap-2 px-3 py-2">
						<span class="min-w-0 flex-1">
							<span class="block font-medium">
								{d.name}
								{#if d.id === kodi.defaultId && kodi.devices.length > 1}
									<span class="ml-1 rounded bg-raised px-1.5 text-xs text-ink"> DEFAULT </span>
								{/if}
							</span>
							<span class="text-xs text-ink-soft">{d.host}:{d.port}</span>
						</span>
						<form method="POST" action="?/kodiTest" use:enhance={submit}>
							<input type="hidden" name="id" value={d.id} />
							<button disabled={busy} class={smallButton}>Test</button>
						</form>
						{#if d.id !== kodi.defaultId}
							<form method="POST" action="?/kodiDefault" use:enhance={submit}>
								<input type="hidden" name="id" value={d.id} />
								<button disabled={busy} class={smallButton}>Make default</button>
							</form>
						{/if}
						<button type="button" onclick={() => (editing = d.id)} class={smallButton}>
							Edit
						</button>
						<form
							method="POST"
							action="?/kodiRemove"
							use:enhance={({ cancel }) => {
								if (!confirm(`Remove ${d.name}?`)) return cancel();
								busy = true;
								return async ({ update }) => {
									await update();
									busy = false;
								};
							}}
						>
							<input type="hidden" name="id" value={d.id} />
							<button disabled={busy} class="{smallButton} text-danger">Remove</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}

		{#if form?.section === 'kodi'}
			<p class="mt-2 text-sm {form.ok ? 'text-ink' : 'text-danger'}">{form.message}</p>
		{/if}

		{#if editing}
			{#key editing}
				<form
					method="POST"
					action="?/kodiSave"
					use:enhance={submit}
					class="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3"
				>
					<input type="hidden" name="id" value={editingDevice?.id ?? ''} />
					<label class="col-span-2 text-xs text-ink-soft">
						Name
						<input
							name="name"
							value={editingDevice?.name ?? 'Living room'}
							maxlength="40"
							class={field}
						/>
					</label>
					<label class="text-xs text-ink-soft">
						Address (IP or hostname)
						<input
							name="host"
							value={editingDevice?.host ?? ''}
							placeholder="192.168.1.50"
							required
							class={field}
						/>
					</label>
					<label class="text-xs text-ink-soft">
						Port
						<input
							name="port"
							value={editingDevice?.port ?? 8080}
							inputmode="numeric"
							class={field}
						/>
					</label>
					<label class="text-xs text-ink-soft">
						Username
						<input
							name="username"
							value={editingDevice?.username ?? 'kodi'}
							autocomplete="off"
							class={field}
						/>
					</label>
					<label class="text-xs text-ink-soft">
						Password
						<input
							name="password"
							type="password"
							autocomplete="new-password"
							placeholder={editingDevice?.hasPassword ? 'Unchanged' : ''}
							class={field}
						/>
					</label>
					<div class="col-span-2 mt-1 flex gap-2">
						<button
							disabled={busy}
							class="rounded-pic bg-raised px-3 py-1.5 text-sm font-semibold text-ink ring-1 ring-line hover:bg-selected disabled:opacity-60"
						>
							{busy ? 'Checking…' : 'Save and test'}
						</button>
						<button
							type="button"
							onclick={() => (editing = null)}
							class="rounded-pic px-3 py-1.5 text-sm text-ink-soft hover:text-ink"
						>
							Cancel
						</button>
					</div>
				</form>
			{/key}
		{:else if kodi.devices.length < kodi.max}
			<button
				type="button"
				onclick={() => (editing = 'new')}
				class="mt-3 rounded-pic border border-line px-3 py-1.5 text-sm hover:bg-raised"
			>
				＋ Add Kodi box
			</button>
		{/if}

		{#if kodi.devices.length}
			<form method="POST" action="?/kodiPrefs" use:enhance={submit} class="mt-5 space-y-3 text-sm">
				<label class="block">
					<span class="text-xs text-ink-soft">When you press Play</span>
					<select
						name="sources"
						value={kodi.prefs.sources}
						class="mt-1 block w-full rounded-pic border border-line bg-panel px-3 py-1.5"
					>
						<option value="pov">Do what POV is set to do</option>
						<option value="auto">Play the best source automatically</option>
						<option value="list">Always show POV’s source list</option>
					</select>
				</label>
				<button disabled={busy} class={smallButton}>Save</button>
			</form>
		{/if}
	</div>

	{#if watchCheck}
		<div class="glass px-3.5 py-4">
			<h2 class="text-xl">Missed watches</h2>
			<p class="mt-2 text-sm text-ink-soft">
				POV tells {user?.service} only once that you’ve finished something. With this on, Watchdeck checks
				five minutes after something passes 80% on this Kodi, and adds it if it’s missing. It counts everything
				watched on this box as yours. Specials and rewatches aren’t checked.
				{#if user?.service === 'MDBList'}
					The check finishes when you next open Watchdeck, because your key is only on your phone.
				{/if}
			</p>
			<form
				method="POST"
				action="?/watchCheck"
				use:enhance={submit}
				bind:this={watchForm}
				class="mt-3"
			>
				<input type="hidden" name="on" value={checkingMine ? 'off' : 'on'} />
				<Chip pressed={checkingMine} onclick={() => !busy && watchForm?.requestSubmit()}>
					Check for missed watches
				</Chip>
			</form>
			{#if watchCheck.on && !checkingMine}
				<p class="mt-2 text-sm text-ink-soft">
					On for {watchCheck.on.name} ({watchCheck.on.service}). Turning it on here moves it to you.
				</p>
			{/if}
			{#if watchCheck.problem}
				<p class="mt-2 text-sm text-danger">{watchCheck.problem}</p>
			{/if}
			{#if form?.section === 'watch-check' && !form.ok}
				<p class="mt-2 text-sm text-danger">{form.message}</p>
			{/if}
			{#if watchCheck.recent.length}
				<ul class="mt-3 divide-y divide-line border-t border-line text-sm">
					{#each watchCheck.recent as r (r.id)}
						<li class="flex items-center justify-between gap-3 py-2">
							<span class="min-w-0 truncate">{r.what}</span>
							<span class="shrink-0 text-ink-soft">{RESULTS[r.result]}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}

	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Spoilers</h2>
		<p class="mt-2 text-sm text-ink-soft">
			Blur the stills and synopses of episodes you haven’t watched. On an episode page, tap to see
			them. Saved on this device.
		</p>
		<!-- A Chip, like other toggles; tapping it submits the form with the opposite value. -->
		<form
			method="POST"
			action="?/spoilers"
			use:enhance={submit}
			bind:this={spoilerForm}
			class="mt-3"
		>
			<input type="hidden" name="hide" value={data.hideSpoilers ? 'off' : 'on'} />
			<Chip pressed={data.hideSpoilers} onclick={() => !busy && spoilerForm?.requestSubmit()}>
				Hide spoilers
			</Chip>
		</form>
		{#if form?.section === 'spoilers' && !form.ok}
			<p class="mt-2 text-sm text-danger">{form.message}</p>
		{/if}
	</div>

	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Home</h2>
		<p class="mt-2 text-sm text-ink-soft">
			Move, rename or remove Home's sections, and add shelves from Discover. Saved on this box for
			your account.
		</p>
		<a
			href={resolve('/home/edit')}
			class="mt-3 inline-block rounded-pic border border-line px-3 py-1.5 text-sm hover:bg-raised"
		>
			Edit Home
		</a>
	</div>

	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Discover</h2>
		<p class="mt-2 text-sm text-ink-soft">
			Choose which shelves Discover shows, and in what order. Saved on this box for your account.
		</p>
		<a
			href={resolve('/discover/edit')}
			class="mt-3 inline-block rounded-pic border border-line px-3 py-1.5 text-sm hover:bg-raised"
		>
			Edit shelves
		</a>
	</div>

	<div class="glass px-3.5 py-4">
		<h2 class="text-xl">Connections</h2>
		<p class="mt-2 text-sm">
			<a href={resolve('/status')} class="underline hover:text-ink">
				Check {user?.service} and TMDB status
			</a>
		</p>
	</div>
</section>
