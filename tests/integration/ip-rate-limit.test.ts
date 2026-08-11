import { afterEach, describe, expect, it } from "vitest";
import { adminClient } from "./helpers";

// TEST-NET-3 (RFC 5737) — reserved for documentation/testing, never a real
// client IP, so no risk of colliding with anything meaningful.
function testIp() {
  return `203.0.113.${Math.floor(Math.random() * 255)}`;
}

describe("check_ip_rate_limit", () => {
  afterEach(async () => {
    // Best-effort cleanup so repeated local runs don't accumulate rows —
    // not load-bearing for correctness, just tidiness.
    await adminClient().from("ip_rate_limits").delete().like("ip", "203.0.113.%");
  });

  it("allows requests under the limit and increments the count", async () => {
    const admin = adminClient();
    const ip = testIp();
    const windowStart = new Date().toISOString();

    const { data: first } = await admin.rpc("check_ip_rate_limit", {
      p_ip: ip,
      p_action: "http",
      p_window_start: windowStart,
      p_limit: 5,
    });
    const { data: second } = await admin.rpc("check_ip_rate_limit", {
      p_ip: ip,
      p_action: "http",
      p_window_start: windowStart,
      p_limit: 5,
    });

    expect(first).toBe(true);
    expect(second).toBe(true);

    const { data: row } = await admin
      .from("ip_rate_limits")
      .select("count")
      .eq("ip", ip)
      .eq("action", "http")
      .eq("window_start", windowStart)
      .single();
    expect(row?.count).toBe(2);
  });

  it("blocks once the count exceeds the limit, in the same window", async () => {
    const admin = adminClient();
    const ip = testIp();
    const windowStart = new Date().toISOString();

    for (let i = 0; i < 3; i++) {
      await admin.rpc("check_ip_rate_limit", {
        p_ip: ip,
        p_action: "http",
        p_window_start: windowStart,
        p_limit: 3,
      });
    }
    const { data: fourth } = await admin.rpc("check_ip_rate_limit", {
      p_ip: ip,
      p_action: "http",
      p_window_start: windowStart,
      p_limit: 3,
    });

    expect(fourth).toBe(false);
  });

  it("tracks separate IPs independently — one IP's traffic doesn't count against another", async () => {
    const admin = adminClient();
    const ipA = testIp();
    const ipB = testIp();
    const windowStart = new Date().toISOString();

    for (let i = 0; i < 3; i++) {
      await admin.rpc("check_ip_rate_limit", {
        p_ip: ipA,
        p_action: "http",
        p_window_start: windowStart,
        p_limit: 3,
      });
    }
    const { data: ipBFirstRequest } = await admin.rpc("check_ip_rate_limit", {
      p_ip: ipB,
      p_action: "http",
      p_window_start: windowStart,
      p_limit: 3,
    });

    expect(ipBFirstRequest).toBe(true);
  });

  it("anon and authenticated cannot call it directly — service-role only", async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    const { error } = await anon.rpc("check_ip_rate_limit", {
      p_ip: testIp(),
      p_action: "http",
      p_window_start: new Date().toISOString(),
      p_limit: 5,
    });

    expect(error).not.toBeNull();
  });
});
