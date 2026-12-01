import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// All routes are dynamic (force-dynamic), so the default (no incremental cache) is enough.
export default defineCloudflareConfig({});
