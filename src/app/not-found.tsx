import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-[70vh] max-w-md place-items-center px-4 text-center">
      <div>
        <p className="text-[13px] font-semibold uppercase tracking-wide text-pepper">404</p>
        <h1 className="mt-1 text-page font-extrabold">This page isn&apos;t on the menu</h1>
        <Link href="/" className="btn-primary mt-5">
          Back to today&apos;s food
        </Link>
      </div>
    </main>
  );
}
