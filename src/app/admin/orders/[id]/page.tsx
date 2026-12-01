import type { Metadata } from "next";
import { AdminOrderView } from "./AdminOrderView";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Order #${(await params).id}` };
}

export default async function AdminOrderPage({ params }: Props) {
  return <AdminOrderView id={(await params).id} />;
}
