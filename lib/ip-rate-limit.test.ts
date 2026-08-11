import { describe, expect, it } from "vitest";
import { clientIp } from "./ip-rate-limit";

describe("clientIp", () => {
  it("extracts the first (real client) IP from a comma-separated x-forwarded-for chain", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1, 10.0.0.2" });
    expect(clientIp(headers)).toBe("203.0.113.5");
  });

  it("trims whitespace around the IP", () => {
    const headers = new Headers({ "x-forwarded-for": "  203.0.113.5  , 10.0.0.1" });
    expect(clientIp(headers)).toBe("203.0.113.5");
  });

  it("handles a single IP with no proxy chain", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.5" });
    expect(clientIp(headers)).toBe("203.0.113.5");
  });

  it("returns null when the header is missing", () => {
    expect(clientIp(new Headers())).toBeNull();
  });
});
