import { describe, expect, it } from "vitest";
import { isAdminEmail } from "./admin";

describe("isAdminEmail", () => {
  it("allows an exact match", () => {
    expect(isAdminEmail("admin@example.com", "admin@example.com")).toBe(true);
  });

  it("rejects a non-matching email", () => {
    expect(isAdminEmail("someone@example.com", "admin@example.com")).toBe(false);
  });

  it("rejects when ADMIN_EMAIL is unset — never treat that as unrestricted access", () => {
    expect(isAdminEmail("anyone@example.com", undefined)).toBe(false);
  });

  it("rejects when there's no session email (logged out)", () => {
    expect(isAdminEmail(null, "admin@example.com")).toBe(false);
    expect(isAdminEmail(undefined, "admin@example.com")).toBe(false);
  });

  it("rejects both unset — the double-empty case must not accidentally match", () => {
    expect(isAdminEmail(undefined, undefined)).toBe(false);
    expect(isAdminEmail("", "")).toBe(false);
  });

  it("is case-sensitive — does not silently normalize", () => {
    expect(isAdminEmail("Admin@Example.com", "admin@example.com")).toBe(false);
  });
});
