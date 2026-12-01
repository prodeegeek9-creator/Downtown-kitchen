"use client";

import Link from "next/link";
import { CategoryMenu, FeaturedCarousel } from "@/components/MenuBrowse";
import { CutoffBanner, DayStrip, SectionTitle } from "@/components/MenuParts";
import { Icon } from "@/components/Icon";
import { MealImage } from "@/components/MealImage";
import { CartBar, Header, Page } from "@/components/Shell";
import { BUSINESS } from "@/lib/config";
import { dateShort, dayKeyOf, nextOrderableDay, relativeDayName, upcomingDeliveryDays, weekdayLong } from "@/lib/dates";
import { mealsForDay } from "@/lib/menu";
import { useNow, useStore } from "@/lib/store";

export default function HomePage() {
  const now = useNow();
  const { orders, hydrated } = useStore();
  const orderDay = nextOrderableDay(now);
  const days = upcomingDeliveryDays(now);
  const afterDay = days[days.indexOf(orderDay) + 1];
  const meals = mealsForDay(orderDay);
  const today = dayKeyOf(now);
  const todaysDelivery = hydrated
    ? orders.find((o) => o.deliveries.some((d) => d.day === today && !d.cancelled))
    : undefined;

  return (
    <>
      <Header />
      <Page className="space-y-5 pt-4">
        <section className="relative -mx-4 flex min-h-[160px] items-center overflow-hidden px-4 sm:min-h-[200px] md:mx-0 md:min-h-[330px] md:px-0">
          <div className="relative z-10 max-w-[58%] sm:max-w-[55%]">
            <h1 className="text-page font-extrabold tracking-tight md:text-[44px] md:leading-[1.08]">
              Home-style Nigerian meals, <span className="text-pepper">delivered.</span>
            </h1>
            <p className="mt-1 text-[14px] text-muted md:mt-3 md:text-[17px]">Cooked fresh every weekday. Order the evening before.</p>
          </div>
          {/* Decorative food photo; edges fade into the page so it sits like a cut-out. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/meals/hero-900.webp"
            srcSet="/meals/hero-480.webp 480w, /meals/hero-900.webp 900w"
            sizes="(min-width: 768px) 480px, 70vw"
            alt=""
            aria-hidden
            fetchPriority="high"
            decoding="async"
            className="pointer-events-none absolute -right-[24%] top-1/2 w-[68%] max-w-[480px] -translate-y-1/2 select-none min-[400px]:-right-[16%] min-[400px]:w-[70%] sm:-right-[8%] sm:w-[56%] md:right-0 md:w-[44%]"
            style={{
              // Fades out before every edge of the photo, so no hard border shows at any width.
              maskImage: "radial-gradient(ellipse closest-side at 52% 52%, #000 62%, transparent 100%)",
              WebkitMaskImage: "radial-gradient(ellipse closest-side at 52% 52%, #000 62%, transparent 100%)",
            }}
          />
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

        <FeaturedCarousel />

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
          <CategoryMenu meals={meals} day={orderDay} />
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
          href={`https://wa.me/${BUSINESS.whatsappNumber}?text=${encodeURIComponent("Hi Downtown Cafeteria, I'd like to order")}`}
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
