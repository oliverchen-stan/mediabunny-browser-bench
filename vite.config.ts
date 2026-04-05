import { defineConfig } from 'vite';

const GITHUB_PAGES_BASE = '/mediabunny-browser-bench/';

export default defineConfig({
	base: process.env.GITHUB_ACTIONS ? GITHUB_PAGES_BASE : '/',
	server: {
		host: '0.0.0.0',
	},
});
