import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// vitest.config.mts doesn't set test.globals, so @testing-library/react's
// own automatic-cleanup detection never triggers — without this, one
// test's render leaks into the next and causes spurious
// "multiple elements found" failures. Global so no test file has to
// remember it individually.
afterEach(() => {
  cleanup();
});
