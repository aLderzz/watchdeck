import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// BUILD_DIR: `npm run try:pretend` keeps its build apart (dev/try.mjs).
			adapter: adapter({ out: process.env.BUILD_DIR || 'build' }),
			// Check for a new app version every 5 minutes (default: hourly), so an
			// open phone tab finds out about a deploy soon (see +layout.svelte).
			version: { pollInterval: 5 * 60_000 }
		})
	]
});
