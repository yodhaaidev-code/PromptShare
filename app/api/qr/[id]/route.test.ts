import { describe, expect, it } from "vitest";
import QRCode from "qrcode";
import { GET } from "./route";

describe("GET /api/qr/[id]", () => {
  it("returns a PNG image", async () => {
    const request = new Request("http://localhost:3000/api/qr/abc-123");
    const res = await GET(request, { params: Promise.resolve({ id: "abc-123" }) });

    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
  });

  it("sets a long, immutable cache header — the same id always encodes the same image", async () => {
    const request = new Request("http://localhost:3000/api/qr/abc-123");
    const res = await GET(request, { params: Promise.resolve({ id: "abc-123" }) });
    expect(res.headers.get("Cache-Control")).toContain("immutable");
  });

  it("encodes the prompt's own detail page URL, derived from the request origin", async () => {
    const request = new Request("https://promptshareexample.com/api/qr/xyz-789");
    const res = await GET(request, { params: Promise.resolve({ id: "xyz-789" }) });
    const buffer = Buffer.from(await res.arrayBuffer());

    // Decode is not bundled with the `qrcode` encoder package, so instead
    // this re-encodes the expected URL and compares the resulting PNG
    // bytes — a mismatch here means the route encoded something else.
    const expected = await QRCode.toBuffer("https://promptshareexample.com/p/xyz-789", {
      type: "png",
      width: 320,
      margin: 2,
    });
    expect(buffer.equals(expected)).toBe(true);
  });

  it("produces different images for different ids", async () => {
    const resA = await GET(new Request("http://localhost:3000/api/qr/id-a"), {
      params: Promise.resolve({ id: "id-a" }),
    });
    const resB = await GET(new Request("http://localhost:3000/api/qr/id-b"), {
      params: Promise.resolve({ id: "id-b" }),
    });
    const bufA = Buffer.from(await resA.arrayBuffer());
    const bufB = Buffer.from(await resB.arrayBuffer());
    expect(bufA.equals(bufB)).toBe(false);
  });
});
