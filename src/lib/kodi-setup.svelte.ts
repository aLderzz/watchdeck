/**
 * "Add your Kodi box" sheet (0.9.5). Play buttons used to hide themselves until a
 * box was added in Settings, so Play (the app's main feature) was easy to miss.
 * Now they always show; with no box saved in this browser, a tap opens this one
 * shared sheet, which points to Settings.
 */
export const kodiSetup = $state<{ open: boolean }>({ open: false });

export function openKodiSetup() {
	kodiSetup.open = true;
}
