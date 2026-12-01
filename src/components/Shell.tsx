"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { cx, naira } from "@/lib/format";
import { cartTotals, useStore } from "@/lib/store";
import { Icon, type IconName } from "./Icon";

/** Brand logo (public/brand). `compact` shows just the cloche mark. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center" aria-label="Downtown Cafeteria home">
      {compact ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/brand/mark.webp" alt="" width={40} height={40} className="size-10" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/brand/logo.webp"
          alt="Downtown Cafeteria"
          width={455}
          height={132}
          fetchPriority="high"
          className="h-9 w-auto md:h-10"
        />
      )}
    </Link>
  );
}

const NAV: { href: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { href: "/", label: "Home", icon: "home", match: (p) => p === "/" },
  { href: "/menu", label: "Menu", icon: "calendar", match: (p) => p.startsWith("/menu") || p.startsWith("/meal") },
  { href: "/cart", label: "Cart", icon: "bag", match: (p) => p.startsWith("/cart") || p.startsWith("/checkout") },
  { href: "/orders", label: "Orders", icon: "receipt", match: (p) => p.startsWith("/orders") },
];

function CartCount({ className }: { className?: string }) {
  const { cart, hydrated } = useStore();
  const n = hydrated ? cartTotals(cart).count : 0;
  if (!n) return null;
  return (
    <span
      className={cx(
        "absolute grid min-w-[18px] h-[18px] place-items-center rounded-full bg-pepper px-1 text-[10px] font-bold text-white ring-2 ring-white",
        className,
      )}
    >
      {n}
    </span>
  );
}

/** Wallet balance (links to account) when signed in; "Sign in" otherwise. */
export function WalletChip() {
  const { wallet, hydrated, user, authReady } = useStore();
  const pathname = usePathname();
  if (authReady && !user) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(pathname)}`}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-pepper px-3.5 text-[13px] font-semibold text-white hover:bg-pepper-dark"
      >
        <Icon name="user" size={16} /> Sign in
      </Link>
    );
  }
  return (
    <Link
      href="/account"
      aria-label="Account and wallet"
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px] font-semibold hover:border-palm"
    >
      <Icon name="wallet" size={16} className="text-pepper" />
      <span className={cx(!hydrated && "opacity-0")}>{naira(wallet)}</span>
    </Link>
  );
}

/** Shown on pages that need an account. */
export function SignInPrompt({ next, title = "Sign in to continue" }: { next: string; title?: string }) {
  return (
    <>
      <Header title={title} />
      <Page className="pt-6">
        <div className="card mx-auto max-w-md p-8 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-pepper-soft text-pepper">
            <Icon name="user" size={26} />
          </span>
          <h1 className="mt-4 text-section font-bold">{title}</h1>
          <p className="mt-1 text-[14px] text-muted">We&apos;ll send a 6-digit code to your email or WhatsApp. No password needed.</p>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn-primary mt-5 w-full">
            Sign in or create account
          </Link>
        </div>
      </Page>
    </>
  );
}

/** Top header. Pass `title` for inner pages (shows back button). */
export function Header({ title, back }: { title?: string; back?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 md:h-16">
        {title ? (
          <>
            <button
              type="button"
              onClick={() => (back ? router.push(back) : router.back())}
              className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-cream-deep md:hidden"
              aria-label="Back"
            >
              <Icon name="chevronLeft" size={22} />
            </button>
            <span className="hidden md:block">
              <Logo />
            </span>
            <h1 className="truncate text-[17px] font-bold md:hidden">{title}</h1>
          </>
        ) : (
          <Logo />
        )}

        <nav className="ml-8 hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cx(
                "relative rounded-lg px-3 py-2 text-[14px] font-semibold",
                n.match(pathname) ? "bg-pepper-soft text-pepper" : "text-ink-soft hover:text-ink",
              )}
            >
              {n.label}
              {n.href === "/cart" && <CartCount className="-right-1 -top-1" />}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <WalletChip />
        </div>
      </div>
    </header>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {NAV.map((n) => {
          const active = n.match(pathname);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                className={cx(
                  "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold",
                  active ? "text-pepper" : "text-muted",
                )}
                aria-current={active ? "page" : undefined}
              >
                <span className="relative">
                  <Icon name={n.icon} size={22} />
                  {n.href === "/cart" && <CartCount className="-right-2.5 -top-1.5" />}
                </span>
                {n.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function Page({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={cx("mx-auto w-full max-w-6xl px-4 pb-nav", className)}>{children}</main>;
}

/** "View cart" bar that floats above the bottom nav once the cart has items. */
export function CartBar() {
  const { cart, hydrated } = useStore();
  if (!hydrated || cart.length === 0) return null;
  const t = cartTotals(cart);
  return (
    <div
      className="fixed inset-x-0 z-30 px-4 md:hidden"
      style={{ bottom: "calc(72px + env(safe-area-inset-bottom))" }}
    >
      <Link
        href="/cart"
        className="mx-auto flex h-12 max-w-md items-center justify-between rounded-xl bg-night px-4 text-white shadow-lg"
      >
        <span className="flex items-center gap-2 text-[14px] font-semibold">
          <span className="grid size-6 place-items-center rounded-md bg-pepper text-[12px]">{t.count}</span>
          View cart
          {t.days > 1 && <span className="font-normal text-white/70">· {t.days} days</span>}
        </span>
        <span className="text-[15px] font-bold">{naira(t.subtotal)}</span>
      </Link>
    </div>
  );
}
