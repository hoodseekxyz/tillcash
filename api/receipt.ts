import type { IncomingMessage, ServerResponse } from "node:http";
import { NotXeno, readReceipt } from "../lib/chain.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const token = new URL(req.url ?? "", "http://x").searchParams.get("token") ?? "";
  const send = (status: number, body: unknown, cache: string) => {
    res.statusCode = status;
    res.setHeader("content-type", "application/json");
    res.setHeader("cache-control", cache);
    res.end(JSON.stringify(body));
  };
  if (!/^0x[0-9a-fA-F]{40}$/.test(token)) return send(400, { error: "address" }, "public, s-maxage=3600");
  try {
    send(200, await readReceipt(token.toLowerCase()), "public, max-age=5, s-maxage=20, stale-while-revalidate=120");
  } catch (e) {
    if (e instanceof NotXeno) return send(404, { error: "not-xeno" }, "public, s-maxage=60");
    console.error(e);
    send(502, { error: "busy" }, "no-store");
  }
}
