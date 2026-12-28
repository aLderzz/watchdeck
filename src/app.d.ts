// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** Signed-in person (null on /welcome when signed out). */
			/** service: the tracking provider's name (Trakt integration). */
			user: { name: string; region: string; service: 'MDBList' | 'Trakt' } | null;
		}
		// interface PageData {}
		/** A Now playing screen over the page, and how many Backs it takes to leave them all. */
		interface NowScreen {
			screen: 'playing' | 'subtitles' | 'audio' | 'info' | 'actor';
			/** TMDB id of the actor on the `actor` screen. */
			person?: number;
			depth: number;
		}
		interface PageState {
			now?: NowScreen;
		}
		// interface Platform {}
	}
}

export {};
