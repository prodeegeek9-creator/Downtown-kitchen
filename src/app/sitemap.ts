import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { serverSupabase } from "@/lib/supabase";

/** Public pages: home, weekly menu and every active meal. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get("host") ?? "localhost";
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${host}`;
  const { data } = await serverSupabase().from("meals").select("id").eq("active", true).order("sort");
  const meals = (data ?? []) as { id: string }[];
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/menu`, changeFrequency: "daily", priority: 0.9 },
    ...meals.map((m) => ({ url: `${base}/meal/${m.id}`, changeFrequency: "weekly" as const, priority: 0.6 })),
  ];
}
