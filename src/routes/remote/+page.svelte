<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { sendKodi, sendRemote, type KodiSummary, type RemoteKey } from '#lib/kodi.ts';
	import { np, pollSoon, setDevice } from '#lib/nowplaying.svelte.ts';

	/**
	 * Kodi remote (Phase 10): a D-pad and the usual Kodi buttons, phone-first.
	 * Arrows repeat while held. Each press goes Watchdeck → Kodi on your network.
	 */

	const kodi = $derived(page.data.kodi as KodiSummary | null | undefined);
	const devices = $derived(kodi?.devices ?? []);
	const device = $derived(devices.find((d) => d.id === np.deviceId));

	let error = $state<string | null>(null);
	let text = $state('');
	let inFlight = false;
	let repeat: ReturnType<typeof setTimeout> | undefined;

	const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

	async function press(key: RemoteKey) {
		if (!np.deviceId) return;
		navigator.vibrate?.(8);
		// Drop presses while one is still on its way, so held arrows don't pile up.
		if (inFlight) return;
		inFlight = true;
		try {
			await sendRemote(np.deviceId, { key });
			error = null;
		} catch (err) {
			error = message(err);
			stopHold();
		} finally {
			inFlight = false;
		}
	}

	function startHold(e: PointerEvent, key: RemoteKey) {
		e.preventDefault();
		stopHold();
		void press(key);
		const again = () => {
			void press(key);
			repeat = setTimeout(again, 140);
		};
		repeat = setTimeout(again, 450);
	}

	function stopHold() {
		clearTimeout(repeat);
		repeat = undefined;
	}

	/** Keyboard (or screen reader) activation, which doesn't send pointer events. */
	function keyboardPress(e: MouseEvent, key: RemoteKey) {
		if (e.detail === 0) void press(key);
	}

	async function transport(cmd: Parameters<typeof sendKodi>[1]) {
		if (!np.deviceId) return;
		navigator.vibrate?.(8);
		try {
			await sendKodi(np.deviceId, cmd);
			error = null;
		} catch (err) {
			error = message(err);
		} finally {
			pollSoon(400);
		}
	}

	function stop() {
		if (confirm(`Stop playback on ${device?.name ?? 'Kodi'}?`)) void transport({ command: 'stop' });
	}

	async function sendTyped(e: SubmitEvent) {
		e.preventDefault();
		if (!np.deviceId || !text) return;
		try {
			await sendRemote(np.deviceId, { text });
			text = '';
			error = null;
		} catch (err) {
			error = message(err);
		}
	}

	const small =
		'flex h-12 flex-col items-center justify-center rounded-xl bg-zinc-900 text-[11px] text-zinc-300 ring-1 ring-zinc-800 active:bg-zinc-700 select-none';
	const arrow =
		'absolute flex items-center justify-center text-zinc-200 active:bg-zinc-700 select-none [touch-action:none] [-webkit-touch-callout:none]';
</script>

<svelte:head>
	<title>Remote · Watchdeck</title>
</svelte:head>

{#snippet chevron(rotate: string)}
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		class="h-7 w-7 fill-none stroke-current stroke-2 {rotate}"
		stroke-linecap="round"
		stroke-linejoin="round"
	>
		<path d="M6 15l6-6 6 6" />
	</svg>
{/snippet}

<!-- On phones this fills the screen exactly (see fitScreen in the layout): the D-pad shrinks to fit. -->
<div class="mx-auto flex w-full max-w-sm flex-col max-sm:min-h-0 max-sm:flex-1">
	<div class="flex items-center justify-between gap-2">
		<h1 class="text-2xl font-bold">Remote</h1>
		{#if devices.length > 1}
			<select
				value={np.deviceId}
				onchange={(e) => setDevice(e.currentTarget.value)}
				aria-label="Kodi box"
				class="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm"
			>
				{#each devices as d (d.id)}
					<option value={d.id}>{d.name}</option>
				{/each}
			</select>
		{:else if device}
			<span class="text-sm text-zinc-400">{device.name}</span>
		{/if}
	</div>

	{#if !devices.length}
		<p class="mt-8 rounded-lg bg-zinc-900 p-4 text-sm text-zinc-300 ring-1 ring-zinc-800">
			Add your Kodi box in <a href={resolve('/settings')} class="underline">Settings</a> to use the remote.
		</p>
	{:else}
		<div class="mt-4 grid grid-cols-4 gap-2 sm:mt-6">
			<button type="button" onclick={() => press('home')} class={small}>Home</button>
			<button type="button" onclick={() => press('info')} class={small}>Info</button>
			<button type="button" onclick={() => press('context')} class={small}>Menu</button>
			<button type="button" onclick={() => press('osd')} class={small}>Player</button>
		</div>

		<!-- D-pad: arrows repeat while held. Sized to the space left (container units). -->
		<div
			class="[container-type:size] my-3 flex min-h-24 items-center justify-center max-sm:flex-1 sm:my-6 sm:h-72"
		>
			<div
				class="relative aspect-square w-[min(100cqw,100cqh,18rem)] overflow-hidden rounded-full bg-zinc-900 ring-1 ring-zinc-800"
			>
				<button
					type="button"
					aria-label="Up"
					onpointerdown={(e) => startHold(e, 'up')}
					onpointerup={stopHold}
					onpointerleave={stopHold}
					onpointercancel={stopHold}
					onclick={(e) => keyboardPress(e, 'up')}
					class="{arrow} inset-x-1/4 top-0 h-1/4 rounded-t-full"
				>
					{@render chevron('')}
				</button>
				<button
					type="button"
					aria-label="Down"
					onpointerdown={(e) => startHold(e, 'down')}
					onpointerup={stopHold}
					onpointerleave={stopHold}
					onpointercancel={stopHold}
					onclick={(e) => keyboardPress(e, 'down')}
					class="{arrow} inset-x-1/4 bottom-0 h-1/4 rounded-b-full"
				>
					{@render chevron('rotate-180')}
				</button>
				<button
					type="button"
					aria-label="Left"
					onpointerdown={(e) => startHold(e, 'left')}
					onpointerup={stopHold}
					onpointerleave={stopHold}
					onpointercancel={stopHold}
					onclick={(e) => keyboardPress(e, 'left')}
					class="{arrow} inset-y-1/4 left-0 w-1/4 rounded-l-full"
				>
					{@render chevron('-rotate-90')}
				</button>
				<button
					type="button"
					aria-label="Right"
					onpointerdown={(e) => startHold(e, 'right')}
					onpointerup={stopHold}
					onpointerleave={stopHold}
					onpointercancel={stopHold}
					onclick={(e) => keyboardPress(e, 'right')}
					class="{arrow} inset-y-1/4 right-0 w-1/4 rounded-r-full"
				>
					{@render chevron('rotate-90')}
				</button>
				<button
					type="button"
					onclick={() => press('select')}
					class="absolute inset-1/4 rounded-full bg-zinc-800 text-lg font-semibold ring-1 ring-zinc-700 select-none active:bg-red-700"
				>
					OK
				</button>
			</div>
		</div>

		<div class="grid grid-cols-3 gap-2">
			<button type="button" onclick={() => press('back')} class="{small} h-14 text-sm">
				Back
			</button>
			<button
				type="button"
				onclick={() => transport({ command: 'toggle' })}
				class="{small} h-14 text-sm"
			>
				Play / Pause
			</button>
			<button type="button" onclick={stop} class="{small} h-14 text-sm">Stop</button>
			<button
				type="button"
				onclick={() => transport({ command: 'seek', seconds: -10 })}
				class={small}
			>
				−10 s
			</button>
			<span></span>
			<button
				type="button"
				onclick={() => transport({ command: 'seek', seconds: 30 })}
				class={small}
			>
				+30 s
			</button>
		</div>

		<form onsubmit={sendTyped} class="mt-3 flex gap-2 sm:mt-6">
			<input
				bind:value={text}
				maxlength="200"
				enterkeyhint="send"
				placeholder="Type into Kodi’s keyboard…"
				title="For searches and logins: open Kodi’s keyboard on the TV first."
				aria-label="Text to send to Kodi"
				class="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-base placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
			/>
			<button class="rounded-md bg-zinc-100 px-4 text-sm font-semibold text-zinc-900">Send</button>
		</form>
		<p class="mt-1 hidden text-xs text-zinc-500 sm:block">
			For searches and logins: open Kodi’s keyboard on the TV first.
		</p>

		{#if error}
			<p class="mt-2 text-sm text-red-400" role="alert">{error}</p>
		{/if}
	{/if}
</div>
