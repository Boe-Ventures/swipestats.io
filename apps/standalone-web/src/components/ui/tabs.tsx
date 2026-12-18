"use client";

import type { VariantProps } from "class-variance-authority";
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva } from "class-variance-authority";

import { cn } from "./lib/utils";

type TabsProps<Value> = Omit<
  TabsPrimitive.Root.Props,
  "value" | "defaultValue" | "onValueChange"
> & {
  value?: Value;
  defaultValue?: Value;
  onValueChange?: (
    value: Value,
    eventDetails: TabsPrimitive.Root.ChangeEventDetails,
  ) => void;
};

/**
 * `Value` is inferred from `value`/`defaultValue`, so `onValueChange` hands
 * back the same union instead of Base UI's untyped tab value. Every
 * `TabsTrigger` in the group must use a `Value` (as with Base UI's `Select`).
 */
function Tabs<Value = TabsPrimitive.Tab.Value>({
  className,
  ...props
}: TabsProps<Value>) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

/**
 * - `default` - the compact shadcn track for switching panels.
 * - `nav` - page navigation with icons (the collection workspace tabs): a
 *   roomier track that hugs its tabs, scrolls sideways when squeezed, and
 *   mutes the inactive tabs.
 */
const tabsListVariants = cva(
  "text-muted-foreground relative isolate inline-flex w-fit items-center",
  {
    variants: {
      variant: {
        default: "bg-muted h-9 justify-center rounded-control p-[3px]",
        nav: "bg-muted min-w-0 flex-initial snap-x snap-proximity scroll-p-1 justify-start gap-1 overflow-x-auto overscroll-x-contain rounded-control p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

type TabsListProps = TabsPrimitive.List.Props &
  VariantProps<typeof tabsListVariants>;

/**
 * The active tab is marked by one pill that slides between tabs, so the
 * background, border and shadow move together instead of fading per tab.
 * Base UI measures the active tab (scroll included) and hands the pill its
 * box through --active-tab-* variables. With reduced motion the pill is
 * hidden and each tab paints its own background, cross-fading instead.
 */
function TabsList({
  className,
  variant,
  activateOnFocus = true,
  children,
  ...props
}: TabsListProps) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant ?? "default"}
      activateOnFocus={activateOnFocus}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    >
      {children}
      <TabsPrimitive.Indicator
        data-slot="tabs-indicator"
        renderBeforeHydration
        className={cn(
          "bg-background dark:border-input dark:bg-input/30 rounded-control absolute top-0 left-0 -z-10 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) translate-y-(--active-tab-top) border border-transparent shadow-sm transition-[translate,width,height] duration-200 ease-out in-data-[variant=nav]:rounded-sm motion-reduce:hidden",
        )}
      />
    </TabsPrimitive.List>
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "dark:data-active:text-foreground focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:outline-ring motion-reduce:data-active:bg-background motion-reduce:dark:data-active:border-input motion-reduce:dark:data-active:bg-input/30 text-foreground dark:text-muted-foreground in-data-[variant=nav]:text-muted-foreground in-data-[variant=nav]:hover:text-foreground in-data-[variant=nav]:data-active:text-foreground rounded-control inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap transition-[color,background-color,box-shadow] duration-200 focus-visible:ring-[3px] focus-visible:outline-1 disabled:pointer-events-none disabled:opacity-50 in-data-[variant=nav]:h-8 in-data-[variant=nav]:min-w-8 in-data-[variant=nav]:flex-none in-data-[variant=nav]:snap-start in-data-[variant=nav]:gap-2 in-data-[variant=nav]:rounded-sm in-data-[variant=nav]:px-3 aria-disabled:pointer-events-none aria-disabled:opacity-50 motion-reduce:data-active:shadow-sm [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
