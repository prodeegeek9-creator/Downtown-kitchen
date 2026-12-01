import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Workers has no built-in image optimiser; serve images as-is until we add the
    // Cloudflare Images binding (see wrangler.jsonc) for real meal photos.
    unoptimized: true,
  },
};

export default nextConfig;

// Lets `next dev` use Cloudflare bindings locally (dev only; not needed for build/start).
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
if (process.env.NODE_ENV === "development") initOpenNextCloudflareForDev();
