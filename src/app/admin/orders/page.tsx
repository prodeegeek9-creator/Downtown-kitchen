import type { Metadata } from "next";
import { OrdersAdminView } from "./OrdersAdminView";

export const metadata: Metadata = { title: "Orders" };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<{ day?: string; status?: string }> }) {
  const { day, status } = await searchParams;
  return <OrdersAdminView requestedDay={day} initialStatus={status} />;
}
