import type { NextRequest } from "next/server";

import { isAdminRequestAuthorized } from "@/lib/admin-request-auth";
import { fetchBlob } from "@/server/services/blob.service";

/** Opens an upload data file for an admin. Private files have no usable link. */
export async function GET(request: NextRequest) {
  if (!(await isAdminRequestAuthorized(request))) {
    return new Response("Unauthorized", { status: 401 });
  }
  const file = await fetchBlob(request.nextUrl.searchParams.get("url") ?? "");
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
