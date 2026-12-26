"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  ChevronsUpDown,
  LogIn,
  LogOut,
  UserPlus,
} from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

import { ConversionModal } from "./dashboard/ConversionModal";
import { ThemeSwitcher, useSignOut } from "./UserDropdown";

/**
 * The sidebar footer for guests. A guest has no way back in, so with results
 * to lose the menu offers saving first and confirms before leaving.
 */
export function GuestMenu({ results }: { results: string[] }) {
  const pathname = usePathname();
  const leave = useSignOut();
  const [saving, setSaving] = useState<"create" | "signin" | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const hasResults = results.length > 0;
  const names = new Intl.ListFormat("en").format(results);

  return (
    <>
      {hasResults && (
        <SidebarMenuItem className="mb-1">
          <SidebarMenuButton
            tooltip="Save your results"
            onClick={() => setSaving("create")}
            className="bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground h-9 justify-center font-medium"
          >
            <Bookmark />
            <span>Save your results</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      )}
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton size="lg">
                <Avatar className="size-8">
                  <AvatarFallback>G</AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-col gap-0.5 text-left">
                  <span className="truncate text-sm font-medium">Guest</span>
                  <span className="text-muted-foreground font-mono text-[11px] uppercase">
                    {hasResults ? "Not saved yet" : "Sign in"}
                  </span>
                </span>
                <ChevronsUpDown className="ml-auto" />
              </SidebarMenuButton>
            }
          />
          {/* With results, the menu opens above the save button, not over it. */}
          <DropdownMenuContent
            className="w-60"
            side="top"
            align="start"
            sideOffset={hasResults ? 48 : undefined}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <p className="text-sm font-semibold">Guest</p>
                <p className="text-muted-foreground text-xs">
                  {hasResults
                    ? `${names} added, not saved`
                    : "Nothing added yet"}
                </p>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {hasResults ? (
              <>
                <DropdownMenuItem onClick={() => setSaving("signin")}>
                  <LogIn className="mr-2 h-4 w-4" />
                  Sign in to another account
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setLeaving(true)}>
                  <LogOut className="mr-2 h-4 w-4" />
                  Leave without saving
                </DropdownMenuItem>
              </>
            ) : (
              <>
                <DropdownMenuLinkItem
                  href={`/signin?returnTo=${encodeURIComponent(pathname)}`}
                >
                  <LogIn className="mr-2 h-4 w-4" />
                  Sign in
                </DropdownMenuLinkItem>
                <DropdownMenuLinkItem href="/signup">
                  <UserPlus className="mr-2 h-4 w-4" />
                  Create account
                </DropdownMenuLinkItem>
              </>
            )}
            <ThemeSwitcher />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>

      <Dialog
        open={leaving}
        onOpenChange={setLeaving}
        size="sm"
        title="Leave without saving?"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              loading={signingOut}
              onClick={() => {
                setSigningOut(true);
                void leave().catch(() => setSigningOut(false));
              }}
            >
              Leave
            </Button>
            <Button
              onClick={() => {
                setLeaving(false);
                setSaving("create");
              }}
            >
              Save your results
            </Button>
          </div>
        }
      >
        <p className="text-muted-foreground text-sm">
          You won&apos;t be able to open your {names} results again.
        </p>
      </Dialog>
      {saving && (
        <ConversionModal
          key={saving}
          open
          initialTab={saving}
          onOpenChange={(open) => !open && setSaving(null)}
        />
      )}
    </>
  );
}
