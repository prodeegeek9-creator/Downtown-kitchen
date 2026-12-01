import type { Metadata } from "next";
import { MenuAdminView } from "./MenuAdminView";

export const metadata: Metadata = { title: "Menu" };

export default async function AdminMenuPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  return <MenuAdminView weekOffset={Number(week) || 0} />;
}
