"use client";

import Link from "next/link";
import { CutoffBanner, DayStrip, MealCard, SectionTitle } from "@/components/MenuParts";
import { Icon } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { CartBar, Header, Page } from "@/components/Shell";
import { BUSINESS } from "@/lib/config";
import { dateShort, dayKeyOf, nextOrderableDay, relativeDayName, upcomingDeliveryDays, weekdayLong } from "@/lib/dates";
import { mealsForDay } from "@/lib/menu";
import { ME, useNow, useStore } from "@/lib/store";

export default function HomePage() {
  const now = useNow();
  const { orders, hydrated } = useStore();
  const orderDay = nextOrderableDay(now);
  const days = upcomingDeliveryDays(now);
  const afterDay = days[days.indexOf(orderDay) + 1];
  const meals = mealsForDay(orderDay);
  const today = dayKeyOf(now);
  const todaysDelivery = hydrated
    ? orders.find((o) => o.customer.id === ME.id && o.deliveries.some((d) => d.day === today && !d.cancelled))
    : undefined;

  return (
    <>
      <Header />
      <Page className="space-y-5 pt-4">
        <section className="flex items-end justify-between gap-4">
          <div>
            <h1 className="text-page font-extrabold tracking-tight">
              Home-style Nigerian meals, <span className="text-pepper">delivered.</span>
            </h1>
            <p className="mt-1 text-[14px] text-muted">Cooked fresh every weekday. Order the evening before.</p>
          </div>
        </section>

        <DayStrip selected={orderDay} hrefFor={(d) => `/menu?day=${d}`} />

        <CutoffBanner day={orderDay} />

        {todaysDelivery && (
          <Link href={`/orders/${todaysDelivery.id}`} className="card flex items-center gap-3 p-3 hover:border-palm">
            <span className="grid size-10 place-items-center rounded-full bg-leaf-soft text-leaf">
              <Icon name="truck" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-bold">Today&apos;s order #{todaysDelivery.id}</span>
              <span className="block text-[12px] text-muted">Track your delivery</span>
            </span>
            <Icon name="chevronRight" className="text-muted" />
          </Link>
        )}

        <section className="space-y-3" aria-labelledby="order-day-title">
          <SectionTitle
            action={
              <Link href={`/menu?day=${orderDay}`} className="text-[13px] font-semibold text-pepper underline-offset-2 hover:underline">
                Full week
              </Link>
            }
          >
            <span id="order-day-title">
              {relativeDayName(orderDay, now)}&apos;s menu
              <span className="ml-2 text-[13px] font-medium text-muted">{dateShort(orderDay)}</span>
            </span>
          </SectionTitle>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {meals.map((m, i) => (
              <MealCard key={m.id} meal={m} day={orderDay} priority={i < 2} />
            ))}
          </div>
        </section>

        {afterDay && (
          <section className="space-y-3" aria-labelledby="next-day-title">
            <SectionTitle
              action={
                <Link href={`/menu?day=${afterDay}`} className="text-[13px] font-semibold text-pepper underline-offset-2 hover:underline">
                  See all
                </Link>
              }
            >
              <span id="next-day-title">
                Coming {weekdayLong(afterDay)}
                <span className="ml-2 text-[13px] font-medium text-muted">{dateShort(afterDay)}</span>
              </span>
            </SectionTitle>
            <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1">
              {mealsForDay(afterDay).map((m) => (
                <Link key={m.id} href={`/meal/${m.id}?day=${afterDay}`} className="w-[132px] shrink-0">
                  <MealImage meal={m} className="aspect-square w-full rounded-card" sizes="132px" />
                  <p className="mt-1.5 truncate text-[13px] font-semibold">{m.name}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <a
          href={`https://wa.me/${BUSINESS.whatsappNumber}?text=${encodeURIComponent("Hi Downtown Kitchen, I'd like to order")}`}
          target="_blank"
          rel="noopener noreferrer"
          className="card flex items-center gap-3 p-3 hover:border-leaf"
        >
          <span className="grid size-10 place-items-center rounded-full bg-[#25D366] text-white">
            <Icon name="whatsapp" size={22} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-bold">Prefer WhatsApp?</span>
            <span className="block text-[12px] text-muted">Order, repeat or change meals in a chat. Reminder every evening at 6 PM.</span>
          </span>
          <Icon name="chevronRight" className="text-muted" />
        </a>
      </Page>
      <CartBar />
    </>
  );
}
