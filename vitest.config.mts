import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/**
 * Two test lanes, deliberately separate:
 *   - unit: pure functions + components, no external dependencies, fast,
 *     runs anywhere (CI included).
 *   - integration: real queries against the local Supabase stack
 *     (`supabase start` must be running). Excluded from the default `test`
 *     run so CI/quick iteration never silently hangs waiting on Docker.
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": import.meta.dirname,
      "server-only": `${import.meta.dirname}/tests/mocks/server-only.ts`,
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    exclude: ["node_modules/**", "tests/integration/**"],
  },
});
