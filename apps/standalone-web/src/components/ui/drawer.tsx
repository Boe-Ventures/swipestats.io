"use client";

import type * as React from "react";
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";

import { cn } from "./lib/utils";

/**
 * A bottom sheet, built on Base UI's Drawer so it shares one layering system
 * with every menu, select and popover in this package: a popup opened inside
 * a sheet stacks above it and takes taps like anywhere else.
 *
 * Swipe down to dismiss. Pass `snapPoints` to rest at more than one height.
 */
function Drawer({ ...props }: DrawerPrimitive.Root.Props) {
  return <DrawerPrimitive.Root {...props} />;
}

function DrawerTrigger({ ...props }: DrawerPrimitive.Trigger.Props) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerPortal({ ...props }: DrawerPrimitive.Portal.Props) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

function DrawerClose({ ...props }: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

// One motion for the sheet and its backdrop, the curve Base UI's own demos
// use. Swiping follows the finger; a release takes as long as the flick says.
const SHEET_MOTION =
  "duration-[450ms] ease-[cubic-bezier(0.32,0.72,0,1)] data-swiping:duration-0 data-ending-style:duration-[calc(var(--drawer-swipe-strength,1)*400ms)]";

function DrawerOverlay({
  className,
  ...props
}: DrawerPrimitive.Backdrop.Props) {
  return (
    <DrawerPrimitive.Backdrop
      data-slot="drawer-overlay"
      className={cn(
        "fixed inset-0 z-50 min-h-dvh bg-black/40 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0",
        SHEET_MOTION,
        className,
      )}
      {...props}
    />
  );
}

function DrawerContent({
  className,
  children,
  dimmed = true,
  keepMounted = false,
  ...props
}: DrawerPrimitive.Popup.Props & {
  className?: string;
  children?: React.ReactNode;
  /** Dim the page behind. Off while a non-modal sheet rests beside it. */
  dimmed?: boolean;
  /** Keep the content rendered while closed: instant to reopen, scroll kept. */
  keepMounted?: boolean;
}) {
  return (
    <DrawerPortal keepMounted={keepMounted}>
      {/* Always mounted, so dimming fades in and out with the sheet. */}
      <DrawerOverlay
        className={cn(!dimmed && "pointer-events-none opacity-0")}
      />
      {/* The viewport passes taps through; only the sheet takes them. A
          modal sheet's backdrop still catches presses outside it. */}
      <DrawerPrimitive.Viewport className="pointer-events-none fixed inset-0 z-50 flex items-end justify-center">
        <DrawerPrimitive.Popup
          data-slot="drawer-content"
          className={cn(
            "group/drawer-content bg-background text-foreground pointer-events-auto relative flex max-h-[calc(100dvh-2.5rem)] w-full touch-none flex-col rounded-t-xl border-t outline-none",
            // Resting height and the drag both move the sheet; the bottom
            // padding shrinks its content by the same amount, so a footer
            // (a composer) stays on screen at a lower snap point and above
            // the software keyboard.
            "[transform:translateY(calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))] [padding-bottom:calc(max(0px,var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px))+var(--drawer-keyboard-inset,0px)+var(--drawer-padding-bottom,0px)+env(safe-area-inset-bottom))]",
            "transition-[transform,padding] data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] data-swiping:select-none",
            // Fill the gap if the sheet is pulled past its top.
            "after:bg-background after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-12 after:content-['']",
            SHEET_MOTION,
            className,
          )}
          {...props}
        >
          <div
            aria-hidden
            className="bg-muted-foreground/25 mx-auto mt-2.5 mb-1 h-1.5 w-12 shrink-0 rounded-full"
          />
          {children}
        </DrawerPrimitive.Popup>
      </DrawerPrimitive.Viewport>
    </DrawerPortal>
  );
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn("flex flex-col gap-1.5 py-4", className)}
      {...props}
    />
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex flex-row justify-end gap-3 py-4", className)}
      {...props}
    />
  );
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      data-slot="drawer-title"
      className={cn("text-foreground font-semibold", className)}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      data-slot="drawer-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

/** Keeps focused fields above a phone's software keyboard. */
const DrawerKeyboardAware = DrawerPrimitive.VirtualKeyboardProvider;

type DrawerSnapPoint = DrawerPrimitive.Root.SnapPoint;

export {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerKeyboardAware,
  DrawerOverlay,
  DrawerPortal,
  DrawerTitle,
  DrawerTrigger,
};
export type { DrawerSnapPoint };
