import { redirect } from "next/navigation";
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/server/better-auth/server";
import { domain, HydrateClient, prefetch } from "@/domain/server";
import { AccountNav } from "./AccountNav";
import { ApiKeysCard } from "./ApiKeysCard";
import { ConnectionsCard } from "./ConnectionsCard";
import { DatingAppsForm } from "./DatingAppsForm";
import { DeleteAccountButton } from "./DeleteAccountButton";
import { EmailVerificationForm } from "./EmailVerificationForm";
import { LocationForm } from "./LocationForm";
import { NewsletterPreferencesForm } from "./NewsletterPreferencesForm";
import { ProfileForm } from "./ProfileForm";
import { SaveGroup } from "./save-group";
import { SelfAssessmentForm } from "./SelfAssessmentForm";
import {
  SettingRow,
  SettingsCard,
  SettingsSection,
  SHOW_DATA_EXPORT,
} from "./settings-ui";
import { SubscriptionCard } from "./SubscriptionCard";

export const metadata = {
  title: "Account Settings - SwipeStats",
  description: "Manage your SwipeStats account settings and preferences.",
};

function RowsFallback({ rows }: { rows: number }) {
  return (
    <div className="space-y-4 p-6">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
}

export default async function AccountPage() {
  const session = await getSession();

  if (!session) {
    redirect("/signin");
  }

  // Awaited: the email row reads this without suspending, so a late result
  // would not match the server's HTML.
  await prefetch(domain.user.me.queryOptions());

  return (
    <HydrateClient>
      <div className="flex flex-col gap-7">
        <div>
          <p className="ss-label">Account</p>
          <h1 className="mt-1 text-[clamp(32px,3.2vw,44px)] leading-[1.05] font-bold tracking-[-0.035em]">
            Settings
          </h1>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[200px_minmax(0,1fr)] xl:gap-8">
          <AccountNav />

          <div className="flex min-w-0 flex-col gap-9">
            <SettingsSection
              id="profile"
              title="Profile"
              description="How you show up in SwipeStats."
            >
              <SettingsCard>
                <Suspense fallback={<RowsFallback rows={3} />}>
                  <ProfileForm>
                    <EmailVerificationForm />
                  </ProfileForm>
                </Suspense>
              </SettingsCard>
            </SettingsSection>

            <SettingsSection
              id="plan"
              title="Plan"
              description="What you have and what you pay."
            >
              <SubscriptionCard />
            </SettingsSection>

            <SettingsSection
              id="about"
              title="About you"
              description="Decides which people you are compared with. Never shown to others."
            >
              <SettingsCard>
                <Suspense fallback={<RowsFallback rows={3} />}>
                  <SaveGroup>
                    <LocationForm />
                    <DatingAppsForm />
                    <SelfAssessmentForm />
                  </SaveGroup>
                </Suspense>
              </SettingsCard>
            </SettingsSection>

            <SettingsSection
              id="email"
              title="Email"
              description="One newsletter, plus a note when something you asked for ships."
            >
              <SettingsCard>
                <Suspense fallback={<RowsFallback rows={2} />}>
                  <NewsletterPreferencesForm />
                </Suspense>
              </SettingsCard>
            </SettingsSection>

            <SettingsSection
              id="connections"
              title="Connections"
              description="AI assistants and keys that can read your SwipeStats data."
            >
              <SettingsCard>
                <ConnectionsCard />
                <ApiKeysCard />
              </SettingsCard>
            </SettingsSection>

            {SHOW_DATA_EXPORT && (
              <SettingsSection
                id="data"
                title="Download your data"
                description="Everything SwipeStats holds about you, in one file."
              >
                <SettingsCard>
                  <SettingRow
                    label="Export"
                    description="Your account, profiles, matches and messages as JSON."
                  >
                    {/* Placeholder until the export exists. */}
                    <p className="text-muted-foreground text-sm">
                      Coming soon.
                    </p>
                  </SettingRow>
                </SettingsCard>
              </SettingsSection>
            )}

            <SettingsSection
              id="delete"
              title="Delete account"
              description="Permanent. There is no undo."
            >
              <SettingsCard danger>
                <SettingRow
                  label="Delete everything"
                  description="Your account, dating app profiles, matches, messages and uploaded files are removed for good."
                >
                  <DeleteAccountButton />
                </SettingRow>
              </SettingsCard>
            </SettingsSection>
          </div>
        </div>
      </div>
    </HydrateClient>
  );
}
