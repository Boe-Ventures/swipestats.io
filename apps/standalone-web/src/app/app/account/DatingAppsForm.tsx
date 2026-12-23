"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { AppLogo } from "@/components/AppLogo";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Field, FieldLabel } from "@/components/ui/form-new";
import { useDomain } from "@/domain/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSaveGroupEntry } from "./save-group";
import { SaveStatus, SettingRow } from "./settings-ui";

export function DatingAppsForm() {
  const domain = useDomain();
  const queryClient = useQueryClient();
  const { data: user } = useQuery(domain.user.me.queryOptions());

  const [activeOnTinder, setActiveOnTinder] = useState(false);
  const [activeOnHinge, setActiveOnHinge] = useState(false);
  const [activeOnBumble, setActiveOnBumble] = useState(false);
  const [activeOnHappn, setActiveOnHappn] = useState(false);
  const [activeOnOther, setActiveOnOther] = useState(false);
  const [otherApps, setOtherApps] = useState("");

  const updateDatingApps = useMutation(
    domain.user.updateDatingApps.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries(domain.user.me.queryOptions());
      },
    }),
  );

  // Update local state when user data loads
  useEffect(() => {
    if (user) {
      setActiveOnTinder(user.activeOnTinder);
      setActiveOnHinge(user.activeOnHinge);
      setActiveOnBumble(user.activeOnBumble);
      setActiveOnHappn(user.activeOnHappn);
      setActiveOnOther(user.activeOnOther);
      setOtherApps(user.otherDatingApps?.join(", ") ?? "");
    }
  }, [user]);

  const save = () => {
    updateDatingApps.mutate({
      activeOnTinder,
      activeOnHinge,
      activeOnBumble,
      activeOnHappn,
      activeOnOther,
      otherDatingApps: otherApps
        ? otherApps.split(",").map((app) => app.trim())
        : [],
    });
  };

  const dirty =
    !!user &&
    (activeOnTinder !== user.activeOnTinder ||
      activeOnHinge !== user.activeOnHinge ||
      activeOnBumble !== user.activeOnBumble ||
      activeOnHappn !== user.activeOnHappn ||
      activeOnOther !== user.activeOnOther ||
      otherApps !== (user.otherDatingApps?.join(", ") ?? ""));

  useSaveGroupEntry({ dirty, pending: updateDatingApps.isPending, save });

  const apps = [
    {
      name: "Tinder",
      logo: "tinder",
      on: activeOnTinder,
      set: setActiveOnTinder,
    },
    { name: "Hinge", logo: "hinge", on: activeOnHinge, set: setActiveOnHinge },
    {
      name: "Bumble",
      logo: "bumble",
      on: activeOnBumble,
      set: setActiveOnBumble,
    },
    { name: "Happn", logo: null, on: activeOnHappn, set: setActiveOnHappn },
  ] as const;

  return (
    <SettingRow
      label="Apps you use"
      description="Including ones we can't import yet."
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
        className="space-y-3"
      >
        <div
          role="group"
          aria-label="Dating apps you use"
          className="flex flex-wrap gap-2"
        >
          {apps.map((app) => (
            <Chip
              key={app.name}
              variant="choice"
              selected={app.on}
              onClick={() => app.set(!app.on)}
            >
              {app.logo && <AppLogo app={app.logo} />}
              {app.name}
            </Chip>
          ))}
          <Chip
            variant="choice"
            selected={activeOnOther}
            onClick={() => setActiveOnOther(!activeOnOther)}
            className={activeOnOther ? undefined : "text-muted-foreground"}
          >
            {!activeOnOther && <Plus aria-hidden="true" />}
            Other
          </Chip>
        </div>

        {activeOnOther && (
          <Field className="max-w-[360px]">
            <FieldLabel
              htmlFor="otherApps"
              className="text-muted-foreground text-xs font-normal"
            >
              Other apps, separated by commas
            </FieldLabel>
            <Input
              id="otherApps"
              type="text"
              value={otherApps}
              onChange={(e) => setOtherApps(e.target.value)}
              placeholder="e.g., OkCupid, Match, Feeld"
            />
          </Field>
        )}

        <SaveStatus
          success={updateDatingApps.isSuccess}
          error={updateDatingApps.error}
          successText="Dating apps updated."
        />
      </form>
    </SettingRow>
  );
}
