<script lang="ts">
	/**
	 * "Add to home screen" guide on Home (0.5.0).
	 *
	 * Why a guide and not an Install button: browsers only offer one-tap install
	 * (the `beforeinstallprompt` event) on HTTPS, and Watchdeck runs over plain
	 * HTTP on the home network. Adding a shortcut by hand still works, so this
	 * card explains the two taps for Chrome on Android and Safari on iPhone.
	 *
	 * It stays hidden when Watchdeck was opened from the shortcut (display-mode
	 * standalone, or `navigator.standalone` on iPhone), and its × or "Done"
	 * hides it for good on this phone (saved in localStorage). On Android over
	 * HTTP the shortcut can open as a normal tab, where standalone isn't set,
	 * so "Done" is what hides it there.
	 */
	const KEY = 'watchdeck:home-screen-guide';

	// Starts hidden and only appears once checked in the browser, so the
	// server-rendered page never flashes it for people who've dismissed it.
	let visible = $state(false);
	let open = $state(false);
	let iphone = $state(false);

	$effect(() => {
		const standalone =
			matchMedia('(display-mode: standalone)').matches ||
			(navigator as Navigator & { standalone?: boolean }).standalone === true;
		let dismissed = false;
		try {
			dismissed = localStorage.getItem(KEY) === 'dismissed';
		} catch {
			// Private browsing can block storage: just show the card.
		}
		// iPadOS reports itself as a Mac, so also check for a touch screen.
		iphone =
			/iPhone|iPad|iPod/.test(navigator.userAgent) ||
			(/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
		visible = !standalone && !dismissed;
	});

	function dismiss() {
		visible = false;
		try {
			localStorage.setItem(KEY, 'dismissed');
		} catch {
			// Nothing to do: it shows again next time.
		}
	}
</script>

{#snippet chromeSteps()}
	<li>
		Tap <span class="font-semibold text-zinc-100">⋮</span> (top right in Chrome).
	</li>
	<li>Tap <span class="font-semibold text-zinc-100">Add to Home screen</span>, then Add.</li>
{/snippet}

{#snippet iphoneSteps()}
	<li>
		Tap
		<svg
			viewBox="0 0 24 24"
			class="inline h-4 w-4 align-[-2px] text-zinc-100"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			aria-hidden="true"
		>
			<path d="M12 3v12M8 7l4-4 4 4" />
			<path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" />
		</svg>
		<span class="font-semibold text-zinc-100">Share</span> in Safari.
	</li>
	<li>
		Tap <span class="font-semibold text-zinc-100">Add to Home Screen</span>, then Add.
	</li>
{/snippet}

{#if visible}
	<section
		class="mb-6 rounded-lg bg-zinc-900 p-3 ring-1 ring-zinc-800"
		aria-label="Add to home screen"
	>
		<div class="flex items-center gap-3">
			<img src="/icon-192.png" alt="" class="h-10 w-10 shrink-0 rounded-lg" />
			<div class="min-w-0 flex-1">
				<p class="text-sm font-medium">Add Watchdeck to your home screen</p>
				<p class="text-xs text-zinc-400">One tap to open it, like an app.</p>
			</div>
			{#if !open}
				<button
					type="button"
					onclick={() => (open = true)}
					class="shrink-0 rounded-md bg-zinc-100 px-3 py-1.5 text-sm font-semibold text-zinc-900"
				>
					How?
				</button>
			{/if}
			<button
				type="button"
				onclick={dismiss}
				aria-label="Don't show again"
				class="-mr-1 shrink-0 rounded p-1 text-zinc-500 hover:text-zinc-200"
			>
				<svg
					viewBox="0 0 24 24"
					class="h-5 w-5"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					aria-hidden="true"
				>
					<path d="M6 6l12 12M18 6L6 18" />
				</svg>
			</button>
		</div>

		{#if open}
			<div class="mt-3 space-y-3 border-t border-zinc-800 pt-3 text-sm text-zinc-300">
				<!-- The steps for this phone come first; the others stay for anyone on another browser. -->
				<div>
					<p class="mb-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
						{iphone ? 'iPhone (Safari)' : 'Android (Chrome)'}
					</p>
					<ol class="list-decimal space-y-1 pl-5">
						{#if iphone}{@render iphoneSteps()}{:else}{@render chromeSteps()}{/if}
					</ol>
				</div>
				<div>
					<p class="mb-1 text-xs font-semibold tracking-wide text-zinc-500 uppercase">
						{iphone ? 'Android (Chrome)' : 'iPhone (Safari)'}
					</p>
					<ol class="list-decimal space-y-1 pl-5">
						{#if iphone}{@render chromeSteps()}{:else}{@render iphoneSteps()}{/if}
					</ol>
				</div>
				<button
					type="button"
					onclick={dismiss}
					class="w-full rounded-md bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-900"
				>
					Done, hide this
				</button>
			</div>
		{/if}
	</section>
{/if}
