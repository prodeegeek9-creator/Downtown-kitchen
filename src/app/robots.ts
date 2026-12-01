import type { MetadataRoute } from "next";
import { headers } from "next/headers";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get("host") ?? "";
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? (host ? `https://${host}` : "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/orders", "/checkout", "/cart", "/login"] },
    sitemap: base ? `${base}/sitemap.xml` : undefined,
  };
}
