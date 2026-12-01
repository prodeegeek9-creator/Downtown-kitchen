import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { mealById } from "@/lib/menu";
import { MealView } from "./MealView";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const meal = mealById((await params).id);
  return { title: meal?.name ?? "Meal" };
}

export default async function MealPage({ params, searchParams }: Props) {
  const [{ id }, { day }] = await Promise.all([params, searchParams]);
  const meal = mealById(id);
  if (!meal) notFound();
  return <MealView mealId={meal.id} requestedDay={day} />;
}
