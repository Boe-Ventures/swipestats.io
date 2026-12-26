// Run in its own process. The real Blob client talks to the real route, so an
// SDK upgrade that changes the request between them fails here.
import "../setup";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mock } from "bun:test";
import { NextRequest } from "next/server";

process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_store_secret";
process.env.BLOB_PRIVATE_READ_WRITE_TOKEN =
  "vercel_blob_rw_privatestore_privatesecret";
const leases: unknown[] = [];
const bindings: unknown[] = [];
await mock.module("@/server/better-auth/server", () => ({
  getSession: () =>
    Promise.resolve({ user: { id: "user" }, session: { id: "session" } }),
}));
await mock.module("@/server/db", () => ({ db: {} }));
await mock.module("@/server/services/transient-upload.service", () => ({
  issueTransientUploadLease: (lease: unknown) => {
    leases.push(lease);
    return Promise.resolve();
  },
  bindTransientUploadFromCallback: (binding: unknown) => {
    bindings.push(binding);
    return Promise.resolve();
  },
}));
const { POST } = await import("@/app/api/blob/client-upload/route");

const origin = "https://www.example.com";
let clientToken = "";
const fetch = async (input: string | URL, init?: RequestInit) => {
  const url = input.toString();
  if (url.startsWith(origin)) {
    const response = await POST(
      new NextRequest(url, { method: "POST", body: init?.body as string }),
    );
    assert.equal(response.status, 200, await response.clone().text());
    ({ clientToken } = (await response.clone().json()) as {
      clientToken: string;
    });
    return response;
  }
  return Response.json({
    url: "https://store.public.blob.vercel-storage.com/data.json",
    downloadUrl: "https://store.public.blob.vercel-storage.com/data.json",
    pathname: "data.json",
    contentType: "application/json",
    contentDisposition: "inline",
    etag: "etag",
  });
};
// The Blob client imports its fetch from here.
await mock.module("undici", () => ({ fetch }));
const { upload } = await import("@vercel/blob/client");

const profileId = "a".repeat(64);
const uploadId = crypto.randomUUID();
for (const [folder, resourceType, idField] of [
  ["tinder-data", "tinder_data", "tinderId"],
  ["hinge-data", "hinge_data", "hingeId"],
] as const) {
  const result = await upload(
    `${folder}/${profileId}/${uploadId}/data.json`,
    new Blob(["{}"], { type: "application/json" }),
    {
      access: "private",
      handleUploadUrl: `${origin}/api/blob/client-upload`,
      clientPayload: JSON.stringify({
        resourceType,
        [idField]: profileId,
        uploadId,
      }),
    },
  );
  assert.match(result.url, /data\.json$/);
  assert.match(clientToken, /^vercel_blob_client_privatestore_/);
  const signed = Buffer.from(clientToken.split("_").at(-1)!, "base64")
    .toString()
    .split(".")
    .at(-1)!;
  const options = JSON.parse(Buffer.from(signed, "base64").toString()) as {
    onUploadCompleted?: { callbackUrl: string };
  };
  assert.equal(
    options.onUploadCompleted?.callbackUrl,
    `${origin}/api/blob/client-upload`,
  );
}
assert.equal(leases.length, 2);

// Profile Compare photos are shown by URL, so they stay in the public store.
await upload(
  "user-photos/user/photo.jpg",
  new Blob(["x"], { type: "image/jpeg" }),
  {
    access: "public",
    handleUploadUrl: `${origin}/api/blob/client-upload`,
    clientPayload: JSON.stringify({
      resourceType: "user_photo",
      resourceId: "gallery",
    }),
  },
);
assert.match(clientToken, /^vercel_blob_client_store_/);

// The callback for a private file is signed with the private store's token.
const callback = (secret: string) => {
  const url = "https://privatestore.private.blob.vercel-storage.com/data.json";
  const body = JSON.stringify({
    type: "blob.upload-completed",
    payload: {
      blob: {
        url,
        downloadUrl: url,
        pathname: "data.json",
        contentType: "application/json",
        contentDisposition: "inline",
      },
      tokenPayload: JSON.stringify({ resourceType: "tinder_data", uploadId }),
    },
  });
  return POST(
    new NextRequest(`${origin}/api/blob/client-upload`, {
      method: "POST",
      body,
      headers: {
        "x-vercel-signature": createHmac("sha256", secret)
          .update(body)
          .digest("hex"),
      },
    }),
  );
};
assert.notEqual(
  (await callback(process.env.BLOB_READ_WRITE_TOKEN)).status,
  200,
);
assert.equal(
  (await callback(process.env.BLOB_PRIVATE_READ_WRITE_TOKEN)).status,
  200,
);
assert.equal(bindings.length, 1);
console.log("client upload ok");
