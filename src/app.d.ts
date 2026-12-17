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
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
