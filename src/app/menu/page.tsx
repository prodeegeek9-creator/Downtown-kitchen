import type { Metadata } from "next";
import { MenuView } from "./MenuView";

export const metadata: Metadata = { title: "Weekly menu" };

export default async function MenuPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day } = await searchParams;
  return <MenuView requestedDay={day} />;
}
