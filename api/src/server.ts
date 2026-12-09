// Local / long-running server entry. On Vercel, src/index.ts (the bare Hono app) is used instead.
import { serve } from "@hono/node-server";
import app from "./app.js";
import { config } from "./config.js";

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`SAFU API listening on http://localhost:${info.port}`);
});
