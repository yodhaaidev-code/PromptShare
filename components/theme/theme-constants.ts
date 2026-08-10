// Deliberately its own plain module, not exported from theme-toggle.tsx.
// A "use client" file's non-component exports resolve to undefined when
// read from a Server Component at module-eval time (the client module is
// a reference stub on the server) — theme-init-script.ts needs the real
// string value while rendering, so this constant has to live outside any
// "use client" boundary.
export const THEME_STORAGE_KEY = "promptShare-theme";
