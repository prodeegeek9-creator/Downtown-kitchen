import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { serverSupabase } from "@/lib/supabase";
import { MealView } from "./MealView";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ day?: string }> };

// One lookup per request, shared by metadata and the page.
const findMeal = cache(async (id: string) => {
  const { data, error } = await serverSupabase().from("meals").select("id,name,short").eq("id", id).eq("active", true).maybeSingle();
  // A network/database error is not "meal doesn't exist": surface it instead of a 404.
  if (error) throw new Error(`Couldn't load meal ${id}: ${error.message}`);
  return data as { id: string; name: string; short: string } | null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const meal = await findMeal((await params).id);
  return { title: meal?.name ?? "Meal", description: meal?.short };
}

export default async function MealPage({ params, searchParams }: Props) {
  const [{ id }, { day }] = await Promise.all([params, searchParams]);
  const meal = await findMeal(id);
  if (!meal) notFound();
  return <MealView mealId={meal.id} requestedDay={day} />;
}
