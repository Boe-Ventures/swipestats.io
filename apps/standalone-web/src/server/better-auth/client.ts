import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";
import {
  adminClient,
  anonymousClient,
  inferAdditionalFields,
  usernameClient,
} from "better-auth/client/plugins";
import type { auth } from "./config";

export const authClient = createAuthClient({
  plugins: [
    oauthProviderClient(),
    usernameClient(),
    adminClient(),
    anonymousClient(),
    inferAdditionalFields<typeof auth>(),
  ],
});

export type Session = typeof auth.$Infer.Session;
