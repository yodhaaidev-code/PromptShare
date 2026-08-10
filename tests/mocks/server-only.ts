// Vitest runs in plain Node, not Next.js's webpack/turbopack build, so the
// real `server-only` package (which throws unconditionally outside that
// build context) would break every unit test for a file that imports it.
// Aliased in vitest.config.mts / vitest.integration.config.mts ONLY — the
// real Next.js build still enforces the actual guard.
export {};
