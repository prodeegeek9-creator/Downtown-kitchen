"use client";

import { CategoryMenu } from "@/components/MenuBrowse";
import { CutoffBanner, DayStrip } from "@/components/MenuParts";
import { CartBar, Header, Page } from "@/components/Shell";
import { dateShort, nextOrderableDay, relativeDayName, upcomingDeliveryDays, weekdayLong } from "@/lib/dates";
import { mealsForDay } from "@/lib/menu";
import { useNow } from "@/lib/store";

export function MenuView({ requestedDay }: { requestedDay?: string }) {
  const now = useNow();
  const days = upcomingDeliveryDays(now);
  const day = requestedDay && days.includes(requestedDay) ? requestedDay : nextOrderableDay(now);
  const meals = mealsForDay(day);
  const rel = relativeDayName(day, now);

  return (
    <>
      <Header title="Weekly menu" back="/" />
      <Page className="space-y-4 pt-4">
        <h1 className="hidden text-page font-extrabold tracking-tight md:block">Weekly menu</h1>
        <DayStrip selected={day} hrefFor={(d) => `/menu?day=${d}`} />
        <div>
          <h2 className="text-section font-bold tracking-tight">
            {rel === weekdayLong(day) ? rel : `${rel}, ${weekdayLong(day)}`}
            <span className="ml-2 text-[13px] font-medium text-muted">{dateShort(day)}</span>
          </h2>
          <p className="text-[13px] text-muted">{meals.length} items on the menu</p>
        </div>
        <CutoffBanner day={day} />
        <CategoryMenu meals={meals} day={day} />
      </Page>
      <CartBar />
    </>
  );
}
