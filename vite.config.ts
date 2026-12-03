import path from "node:path";
import { fileURLToPath } from "node:url";
import optimizeLocales from "@react-aria/optimize-locales-plugin";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
	return {
		define: {
			// react-autocomplete references `global.window` (Node-style); browsers only have globalThis.
			global: "globalThis",
		},
		resolve: {
			tsconfigPaths: true,
		},
		// `.env`, `.env.local`, `.env.[mode]`, `.env.[mode].local` — loaded from here.
		// Only variables prefixed with `VITE_` are exposed to client code via `import.meta.env`.
		envDir: path.resolve(__dirname),
		build: {
			outDir: "build",
		},
		css: {
			preprocessorOptions: {
				// Both keys: Vite passes `lang` from the file extension (`scss` vs `sass`).
				scss: {
					loadPaths: [path.resolve(__dirname, "src")],
					// Avoid flooding the dev server; @import still works until Dart Sass 3.
					silenceDeprecations: ["import" as const],
				},
				sass: {
					loadPaths: [path.resolve(__dirname, "src")],
					silenceDeprecations: ["import" as const],
				},
			},
		},
		server: {
			port: 4763,
		},
		preview: {
			port: 4763,
			host: true,
		},
		plugins: [
			tanstackRouter({
				target: "react",
				autoCodeSplitting: true,
			}),
			tailwindcss(),
			react(),
			babel({
				presets: [reactCompilerPreset({ target: "19" })],
			}),
			// Strip unused non-English React Aria locale tables (~30+ locales).
			optimizeLocales.vite({
				locales: ["en-US"],
			}),
		],
	};
});
