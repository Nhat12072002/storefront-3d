import { connection } from "next/server";

import { db } from "@/lib/db";

/** Liveness + database check. Always evaluated at request time. */
export async function GET(): Promise<Response> {
  await connection();
  try {
    const productCount = await db.product.count();
    return Response.json({ status: "ok", database: "ok", productCount });
  } catch (error) {
    console.error("Health check failed", { error });
    return Response.json({ status: "degraded", database: "unreachable" }, { status: 503 });
  }
}
