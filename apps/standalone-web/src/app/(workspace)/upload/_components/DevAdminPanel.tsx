import Link from "next/link";
import { DevDeleteButton } from "./DevDeleteButton";

interface DevAdminPanelProps {
  provider: "tinder" | "hinge";
  scenario: string;
  /** The saved tinderId or hingeId (per `provider`). */
  profileId: string;
  onDeleteProfile: (profileId: string) => void;
  isDeletingProfile: boolean;
}

export function DevAdminPanel({
  provider,
  scenario,
  profileId,
  onDeleteProfile,
  isDeletingProfile,
}: DevAdminPanelProps) {
  return (
    <div className="mt-6 rounded-lg border-2 border-red-300 bg-red-50 p-4 dark:border-red-800 dark:bg-red-950/40">
      <h3 className="mb-2 text-sm font-semibold text-red-900 dark:text-red-200">
        Dev Admin Tools
      </h3>

      <p className="mb-3 text-xs text-red-700 dark:text-red-400">
        {scenario}: {profileId.slice(0, 12)}...
      </p>

      <div className="mb-3 flex flex-col gap-2">
        <Link
          href={`/app/insights/${provider}/${profileId}`}
          className="rounded bg-blue-600 px-3 py-1.5 text-center text-xs font-medium text-white hover:bg-blue-700"
        >
          View Your Profile Insights
        </Link>
        {provider === "tinder" && (
          <Link
            href={`/app/insights/tinder/${profileId}/classic`}
            className="rounded bg-purple-600 px-3 py-1.5 text-center text-xs font-medium text-white hover:bg-purple-700"
          >
            View Classic Insights
          </Link>
        )}
      </div>

      <DevDeleteButton
        profileId={profileId}
        buttonText="Delete Your Profile"
        confirmMessage={`Delete profile ${profileId}? This will cascade delete all related data (matches, messages, usage, etc.).`}
        onDelete={onDeleteProfile}
        isPending={isDeletingProfile}
      />
    </div>
  );
}
