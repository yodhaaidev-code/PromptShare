import { config } from "dotenv";
import path from "node:path";

// Integration tests run outside Next.js, so .env.local isn't auto-loaded —
// load it explicitly. Real values here point at the LOCAL Supabase stack
// only (helpers.ts refuses to run against anything else).
config({ path: path.resolve(__dirname, "../../.env.local") });
