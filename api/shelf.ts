import type { IncomingMessage, ServerResponse } from "node:http";
import { readShelf } from "../lib/chain.js";

export default async function handler(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader("content-type", "application/json");
  try {
    const body = JSON.stringify(await readShelf());
    res.setHeader("cache-control", "public, max-age=15, s-maxage=60, stale-while-revalidate=600");
    res.end(body);
  } catch (e) {
    console.error(e);
    res.statusCode = 502;
    res.setHeader("cache-control", "no-store");
    res.end('{"error":"busy"}');
  }
}
