import QRCode from "qrcode";
import { NextResponse } from "next/server";

/**
 * Generated on demand, never stored (PROJECT_TECHNICAL_ARCHITECTURE.md §5) —
 * pure computation from the id in the URL, no DB lookup needed since the
 * encoded content is just the prompt's own page URL. HTTP caching (not
 * Supabase Storage) is fine and cheap since the same id always encodes to
 * the same image.
 *
 * Route params are async in this Next.js version — always await ctx.params.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/qr/[id]">) {
  const { id } = await ctx.params;
  const { origin } = new URL(request.url);
  const targetUrl = `${origin}/p/${id}`;

  const png = await QRCode.toBuffer(targetUrl, {
    type: "png",
    width: 320,
    margin: 2,
  });

  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
