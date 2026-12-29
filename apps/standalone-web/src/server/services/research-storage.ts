import { readPrivateBlob } from "./blob.service";

function researchStore(url: string) {
  const parsed = new URL(url);
  const host = /^[a-z0-9-]+\.(public|private)\.blob\.vercel-storage\.com$/.exec(
    parsed.hostname,
  );
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.search ||
    parsed.hash ||
    !host ||
    !parsed.pathname.startsWith("/datasets/")
  ) {
    throw new Error("Unsupported research storage URL");
  }
  return host[1];
}

export async function readResearchBlob(url: string) {
  if (researchStore(url) === "private") {
    // Retrying generation can replace a dataset at the same path.
    const file = await readPrivateBlob(url, { useCache: false });
    if (!file) throw new Error("Research file unavailable");
    return {
      statusCode: 200 as const,
      stream: file.stream,
      blob: { size: file.size },
    };
  }
  // Call only after entitlement checks. Keep the storage URL server-side.
  const response = await fetch(url, { redirect: "error", cache: "no-store" });
  if (!response.ok || !response.body)
    throw new Error("Research file unavailable");
  const length = response.headers.get("content-length");
  return {
    statusCode: 200 as const,
    stream: response.body,
    blob: { size: length === null ? undefined : Number(length) },
  };
}
