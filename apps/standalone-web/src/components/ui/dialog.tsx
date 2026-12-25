"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";

import { cn } from "./lib/utils";

import { useMediaQuery } from "./hooks/use-media-query";
import {
  Drawer,
  DrawerClose as DrawerClosePrimitive,
  DrawerContent as DrawerContentPrimitive,
  DrawerDescription as DrawerDescriptionPrimitive,
  DrawerFooter as DrawerFooterPrimitive,
  DrawerHeader as DrawerHeaderPrimitive,
  DrawerKeyboardAware,
  DrawerOverlay as DrawerOverlayPrimitive,
  DrawerPortal as DrawerPortalPrimitive,
  DrawerTitle as DrawerTitlePrimitive,
  DrawerTrigger as DrawerTriggerPrimitive,
} from "./drawer";

/**
 * Every dialog and sheet is as tall as its content, up to the screen. Past
 * that, only its middle scrolls: mark it with `DialogBody` and the title and
 * buttons stay in view. A dialog without a `DialogBody` scrolls as a whole.
 */
const SCROLL_WITHOUT_BODY =
  "[&:not(:has([data-slot=dialog-body]))]:overflow-y-auto";

const DialogResponsiveContext = React.createContext<boolean | null>(null);

function useDialogIsDesktop() {
  const isDesktop = React.useContext(DialogResponsiveContext);

  if (isDesktop === null) {
    throw new Error("Responsive dialog parts must be used within DialogRoot");
  }

  return isDesktop;
}

// Original Dialog Components (Desktop)
function DesktopDialogRoot({
  ...props
}: Omit<DialogPrimitive.Root.Props, "children"> & {
  children?: React.ReactNode;
}) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTriggerPrimitive({
  render,
  nativeButton,
  ...props
}: Omit<
  DialogPrimitive.Trigger.Props,
  "children" | "className" | "style" | "render" | "handle"
> & {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  render?: React.ReactElement;
}) {
  return (
    <DialogPrimitive.Trigger
      data-slot="dialog-trigger"
      render={render}
      nativeButton={nativeButton}
      {...props}
    />
  );
}

function DialogPortalPrimitive({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClosePrimitive({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlayPrimitive({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

function DialogContentPrimitive({
  className,
  children,
  showCloseButton = true,
  size = "default",
  dimParent = false,
  ...props
}: Omit<
  DialogPrimitive.Popup.Props,
  "children" | "className" | "style" | "render"
> & {
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  showCloseButton?: boolean;
  /** Base UI hides a nested dialog's backdrop; this keeps it. */
  dimParent?: boolean;
  size?: "default" | "sm" | "lg" | "xl" | "sheet" | "2xl" | "full";
}) {
  return (
    <DialogPortalPrimitive data-slot="dialog-portal">
      <DialogOverlayPrimitive forceRender={dimParent} />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "bg-background rounded-panel fixed top-[50%] left-[50%] z-50 flex max-h-[calc(100dvh-4rem)] w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] flex-col gap-4 border p-(--dialog-gutter) shadow-lg transition-[opacity,transform] duration-200 outline-none [--dialog-gutter:--spacing(6)] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          SCROLL_WITHOUT_BODY,
          {
            "sm:max-w-lg": size === "default",
            "sm:max-w-sm": size === "sm",
            "sm:max-w-2xl": size === "lg",
            "sm:max-w-4xl": size === "xl",
            // 1040px: wide pickers, such as the city picker's four columns.
            "sm:max-w-260": size === "sheet",
            "sm:max-w-6xl": size === "2xl",
            "sm:max-w-[calc(100vw-2rem)]": size === "full",
          },
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="bg-muted hover:bg-muted/80 focus-visible:ring-ring/50 absolute top-3 right-3 rounded-full p-2 opacity-80 transition-all hover:scale-105 hover:opacity-100 focus-visible:ring-[3px] focus-visible:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortalPrimitive>
  );
}

function DialogHeaderPrimitive({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  );
}

function DialogFooterPrimitive({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex flex-row justify-end gap-3 py-4", className)}
      {...props}
    />
  );
}

function DialogTitlePrimitive({
  className,
  ...props
}: Omit<DialogPrimitive.Title.Props, "className" | "style"> & {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescriptionPrimitive({
  className,
  ...props
}: Omit<DialogPrimitive.Description.Props, "className" | "style"> & {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

// Responsive Dialog Components (Public API)
type DialogRootProps = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  modal?: boolean;
  children?: React.ReactNode;
};

function DialogRoot(props: DialogRootProps) {
  const isDesktop = useMediaQuery("(min-width: 768px)");

  // The server can't know the width, so it renders the desktop dialog, and
  // so does the first client render (hydration must match). A phone then
  // switches to the bottom sheet. Both are Base UI, so the parts and props
  // are the same; only the presentation changes.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => {
    setMounted(true);
  }, []);

  const showDrawer = mounted && !isDesktop;

  return (
    <DialogResponsiveContext.Provider value={!showDrawer}>
      {showDrawer ? (
        <Drawer {...props}>
          {/* Fields in a sheet stay above the phone's keyboard. */}
          <DrawerKeyboardAware>{props.children}</DrawerKeyboardAware>
        </Drawer>
      ) : (
        <DesktopDialogRoot {...props} />
      )}
    </DialogResponsiveContext.Provider>
  );
}

function DialogTrigger({
  render,
  children,
  ...props
}: React.ComponentProps<typeof DialogTriggerPrimitive>) {
  const isDesktop = useDialogIsDesktop();

  const Trigger = isDesktop ? DialogTriggerPrimitive : DrawerTriggerPrimitive;
  const nativeButton =
    props.nativeButton ??
    (typeof render?.type === "string" ? render.type === "button" : undefined);
  const triggerProps = { ...props, render, nativeButton };
  return children === undefined ? (
    <Trigger {...triggerProps} />
  ) : (
    <Trigger {...triggerProps}>{children}</Trigger>
  );
}

function DialogContent({
  className,
  children,
  size = "default",
  ...props
}: React.ComponentProps<typeof DialogContentPrimitive> & {
  size?: "default" | "sm" | "lg" | "xl" | "sheet" | "2xl" | "full";
}) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return (
      <DialogContentPrimitive className={className} size={size} {...props}>
        {children}
      </DialogContentPrimitive>
    );
  }

  // The drawer supports neither of these.
  const {
    showCloseButton: _showCloseButton,
    dimParent: _dimParent,
    ...drawerProps
  } = props;

  return (
    <DrawerContentPrimitive
      className={cn(
        className,
        // On a phone the sheet owns its shape. A dialog's className keeps its
        // colours and inner layout (gap, flex); its desktop padding, width,
        // height, corners and overflow give way to these.
        "w-full max-w-none overflow-visible p-0 px-(--dialog-gutter) [--dialog-gutter:--spacing(4)] [--drawer-padding-bottom:--spacing(4)] sm:max-w-none sm:p-0 sm:px-(--dialog-gutter)",
        size === "full"
          ? // Photos and video: the whole screen, still swiped down to close.
            "h-dvh max-h-dvh rounded-none sm:rounded-none"
          : "h-auto max-h-[calc(100dvh-2.5rem)] rounded-t-xl rounded-b-none sm:rounded-t-xl sm:rounded-b-none",
      )}
      {...drawerProps}
    >
      {/* The sheet itself takes swipes; this column takes scrolls. It reaches
          the sheet's edges, so a scrollbar runs along the edge. */}
      <div
        className={cn(
          "-mx-(--dialog-gutter) flex min-h-0 flex-1 touch-auto flex-col overscroll-contain px-(--dialog-gutter)",
          SCROLL_WITHOUT_BODY,
        )}
      >
        {children}
      </div>
    </DrawerContentPrimitive>
  );
}

/**
 * The scrolling part of a dialog or sheet. It reaches the panel's edges, so a
 * scrollbar sits at the edge, and pads its content back to the same gutter as
 * the header: every line in the panel starts at one x.
 */
function DialogBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn(
        "-mx-(--dialog-gutter) min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain px-(--dialog-gutter)",
        className,
      )}
      {...props}
    />
  );
}

function DialogHeader({
  className,
  ...props
}: React.ComponentProps<typeof DialogHeaderPrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogHeaderPrimitive className={className} {...props} />;
  }

  return <DrawerHeaderPrimitive className={className} {...props} />;
}

function DialogFooter({
  className,
  ...props
}: React.ComponentProps<typeof DialogFooterPrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogFooterPrimitive className={className} {...props} />;
  }

  return <DrawerFooterPrimitive className={className} {...props} />;
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogTitlePrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogTitlePrimitive className={className} {...props} />;
  }

  // Left-aligned like the content under it, so the panel has one edge.
  return (
    <DrawerTitlePrimitive className={cn("text-lg", className)} {...props} />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescriptionPrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogDescriptionPrimitive className={className} {...props} />;
  }

  return <DrawerDescriptionPrimitive className={className} {...props} />;
}

function DialogClose({
  className,
  ...props
}: React.ComponentProps<typeof DialogClosePrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogClosePrimitive className={className} {...props} />;
  }

  return <DrawerClosePrimitive className={className} {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogOverlayPrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogOverlayPrimitive className={className} {...props} />;
  }

  return (
    <DrawerOverlayPrimitive
      className={typeof className === "string" ? className : undefined}
      {...props}
    />
  );
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPortalPrimitive>) {
  const isDesktop = useDialogIsDesktop();

  if (isDesktop) {
    return <DialogPortalPrimitive {...props} />;
  }

  return <DrawerPortalPrimitive {...props} />;
}

export {
  DialogRoot,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};

type DialogProps = {
  title: React.ReactNode;
  /** Fixed toolbar or tabs between the header and scrolling body. */
  subHeader?: React.ReactNode;
  description?: string;
  children: React.ReactNode;
  trigger?: React.ReactElement;
  footer?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  showCloseButton?: boolean;
  size?: "default" | "sm" | "lg" | "xl" | "sheet" | "2xl" | "full";
};

export function Dialog({
  title,
  subHeader,
  description,
  children,
  trigger,
  footer,
  open,
  onOpenChange,
  className,
  showCloseButton = true,
  size = "default",
}: DialogProps) {
  return (
    <DialogRoot open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger render={trigger} />}
      <DialogContent
        className={className}
        showCloseButton={showCloseButton}
        size={size}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        {subHeader != null && (
          <div className="shrink-0 pt-2 pb-3 md:pb-2">{subHeader}</div>
        )}
        {/* One gutter of space above and below the content. Without a footer the
            panel's own padding is that space; pb-1 keeps focus rings unclipped. */}
        <DialogBody className={footer ? undefined : "-mb-1"}>
          <div
            className={cn(
              subHeader == null && "pt-2",
              footer ? "pb-4 md:pb-2" : "pb-1",
            )}
          >
            {children}
          </div>
        </DialogBody>
        {footer && (
          <DialogFooter className="border-t pt-4 pb-0">
            <div className="w-full">{footer}</div>
          </DialogFooter>
        )}
      </DialogContent>
    </DialogRoot>
  );
}
