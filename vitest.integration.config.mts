import { defineConfig } from "vitest/config";

/**
 * Integration lane — real Postgres via the local Supabase stack. Requires
 * `supabase start` to already be running. Node environment (no DOM needed),
 * longer timeout (network round trips to 127.0.0.1, still fast, but not
 * jsdom-unit-test fast).
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": import.meta.dirname,
      "server-only": `${import.meta.dirname}/tests/mocks/server-only.ts`,
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["./tests/integration/setup.ts"],
    testTimeout: 15000,
    // Local GoTrue admin user-creation/deletion has been observed to slow
    // down intermittently after hours of sustained repeated test-user
    // churn in this environment (product code was unaffected — the actual
    // test assertions passed, only cleanup hooks timed out at 20s). 45s
    // gives real slowness room without masking a genuine hang.
    hookTimeout: 45000,
    fileParallelism: false, // shared DB state — avoid cross-test races
  },
});
