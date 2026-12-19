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
		'w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-sm focus:border-red-500 focus:outline-none';
	const smallButton = 'rounded-md px-2 py-1 text-xs ring-1 ring-zinc-700 hover:bg-zinc-800';
</script>

<svelte:head>
	<title>Settings · Watchdeck</title>
</svelte:head>

<h1 class="text-2xl font-bold">Settings</h1>

<section class="mt-6 max-w-lg space-y-10">
	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Account</h2>
		<p class="mt-2">
			Signed in to {user?.service} as <strong>{user?.name}</strong>
		</p>
		<form method="POST" action="?/signout" class="mt-3">
			<button class="rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800">
				Sign out
			</button>
		</form>
	</div>

	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Library</h2>
		<p class="mt-2 text-sm text-zinc-400">
			Your library is kept for 15 minutes, and changes you make here update it straight away. Resync
			only if something changed outside Watchdeck and you need it now: each resync uses {user?.service}
			requests.
		</p>
		<form method="POST" action="?/resync" use:enhance={submit} class="mt-3">
			<button
				disabled={busy}
				class="rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800 disabled:opacity-60"
			>
				Resync with {user?.service}
			</button>
		</form>
		{#if form?.section === 'sync'}
			<p class="mt-2 text-sm {form.ok ? 'text-green-400' : 'text-red-400'}">{form.message}</p>
		{/if}
	</div>

	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Streaming region</h2>
		<p class="mt-2 text-sm text-zinc-400">
			Used for where to watch, age ratings, and the Top 10 charts.
		</p>
		{#if data.regions.ok}
			<form method="POST" action="?/region" use:enhance class="mt-3 flex gap-2">
				<select
					name="region"
					value={user?.region}
					aria-label="Streaming region"
					class="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm"
				>
					{#each data.regions.data as r (r.code)}
						<option value={r.code}>{r.name}</option>
					{/each}
				</select>
				<button
					class="rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-semibold text-zinc-900 hover:bg-white"
				>
					Save
				</button>
			</form>
		{:else}
			<p class="mt-2 text-sm text-red-400">
				Couldn’t load the list of countries: {data.regions.message}
			</p>
		{/if}
		{#if form?.section === 'region'}
			<p class="mt-2 text-sm {form.ok ? 'text-green-400' : 'text-red-400'}">{form.message}</p>
		{/if}
	</div>

	<div id="kodi" class="scroll-mt-20">
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Kodi</h2>
		<p class="mt-2 text-sm text-zinc-400">
			Adds Play buttons that start films and episodes in POV on your Kodi box. In Kodi, turn on
			Settings › Services › Control › <em>Allow remote control via HTTP</em> and set a username and password.
			Logins are stored encrypted in a cookie on this browser only.
		</p>

		{#if kodi.devices.length}
			<ul class="mt-3 divide-y divide-zinc-800 rounded-lg ring-1 ring-zinc-800">
				{#each kodi.devices as d (d.id)}
					<li class="flex flex-wrap items-center gap-2 px-3 py-2">
						<span class="min-w-0 flex-1">
							<span class="block font-medium">
								{d.name}
								{#if d.id === kodi.defaultId && kodi.devices.length > 1}
									<span class="ml-1 rounded bg-zinc-800 px-1.5 text-[10px] text-zinc-300">
										DEFAULT
									</span>
								{/if}
							</span>
							<span class="text-xs text-zinc-500">{d.host}:{d.port}</span>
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
							<button disabled={busy} class="{smallButton} text-red-300">Remove</button>
						</form>
					</li>
				{/each}
			</ul>
		{/if}

		{#if form?.section === 'kodi'}
			<p class="mt-2 text-sm {form.ok ? 'text-green-400' : 'text-red-400'}">{form.message}</p>
		{/if}

		{#if editing}
			{#key editing}
				<form
					method="POST"
					action="?/kodiSave"
					use:enhance={submit}
					class="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
				>
					<input type="hidden" name="id" value={editingDevice?.id ?? ''} />
					<label class="col-span-2 text-xs text-zinc-400">
						Name
						<input
							name="name"
							value={editingDevice?.name ?? 'Living room'}
							maxlength="40"
							class={field}
						/>
					</label>
					<label class="text-xs text-zinc-400">
						Address (IP or hostname)
						<input
							name="host"
							value={editingDevice?.host ?? ''}
							placeholder="192.168.1.50"
							required
							class={field}
						/>
					</label>
					<label class="text-xs text-zinc-400">
						Port
						<input
							name="port"
							value={editingDevice?.port ?? 8080}
							inputmode="numeric"
							class={field}
						/>
					</label>
					<label class="text-xs text-zinc-400">
						Username
						<input
							name="username"
							value={editingDevice?.username ?? 'kodi'}
							autocomplete="off"
							class={field}
						/>
					</label>
					<label class="text-xs text-zinc-400">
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
							class="rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-semibold text-zinc-900 hover:bg-white disabled:opacity-60"
						>
							{busy ? 'Checking…' : 'Save and test'}
						</button>
						<button
							type="button"
							onclick={() => (editing = null)}
							class="rounded-md px-3 py-1.5 text-sm text-zinc-400 hover:text-white"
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
				class="mt-3 rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800"
			>
				＋ Add Kodi box
			</button>
		{/if}

		{#if kodi.devices.length}
			<form method="POST" action="?/kodiPrefs" use:enhance={submit} class="mt-5 space-y-3 text-sm">
				<label class="block">
					<span class="text-xs text-zinc-400">When you press Play</span>
					<select
						name="sources"
						value={kodi.prefs.sources}
						class="mt-1 block w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5"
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

	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Spoilers</h2>
		<p class="mt-2 text-sm text-zinc-400">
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
			<p class="mt-2 text-sm text-red-400">{form.message}</p>
		{/if}
	</div>

	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Home</h2>
		<p class="mt-2 text-sm text-zinc-400">
			Move, rename or remove Home's sections, and add shelves from Discover. Saved on this box for
			your account.
		</p>
		<a
			href={resolve('/home/edit')}
			class="mt-3 inline-block rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800"
		>
			Edit Home
		</a>
	</div>

	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Discover</h2>
		<p class="mt-2 text-sm text-zinc-400">
			Choose which shelves Discover shows, and in what order. Saved on this box for your account.
		</p>
		<a
			href={resolve('/discover/edit')}
			class="mt-3 inline-block rounded-md border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-800"
		>
			Edit shelves
		</a>
	</div>

	<div>
		<h2 class="text-sm font-semibold tracking-wide text-zinc-400 uppercase">Connections</h2>
		<p class="mt-2 text-sm">
			<a href={resolve('/status')} class="underline hover:text-zinc-200">
				Check {user?.service} and TMDB status
			</a>
		</p>
	</div>
</section>
