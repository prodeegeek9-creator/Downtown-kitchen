import type { Metadata } from "next";
import { KitchenView } from "./KitchenView";

export const metadata: Metadata = { title: "Kitchen production" };

export default async function KitchenPage({ searchParams }: { searchParams: Promise<{ day?: string; view?: string }> }) {
  const { day, view } = await searchParams;
  return <KitchenView requestedDay={day} view={view === "packing" ? "packing" : "cook"} />;
}
