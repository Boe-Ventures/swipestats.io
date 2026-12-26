"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { addDays, format, subYears } from "date-fns";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  ReferenceArea,
  ReferenceLine,
  usePlotArea,
} from "recharts";
import {
  CalendarIcon,
  Plus,
  BarChart3,
  Calendar as CalendarIconOutline,
} from "lucide-react";
import { cn } from "@/components/ui";
import type { ChartConfig } from "@/components/ui/chart";
import { entriesOf } from "@/lib/utils/guards";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ChartContainer, ChartTooltip } from "@/components/ui/chart";
import {
  SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useMediaQuery } from "@/components/ui/hooks/use-media-query";
import { Controller, FormProvider, Field } from "@/components/ui/form-new";
import type { DateRange } from "react-day-picker";
import type { Event } from "@/server/db/schema";
import {
  ActivityTooltipContent,
  type ActivityTooltipLabels,
} from "./ActivityTooltipContent";
import { GranularitySelector } from "./GranularitySelector";
import { AddEventDialog } from "@/app/app/events/AddEventDialog";
import {
  aggregateUsageData,
  alignUsageToComparisonPeriod,
  filterUsageByDateRange,
  fillUsagePeriodRange,
  calculateInclusiveDateRange,
  calculatePreviousPeriod,
  getUsagePeriodDisplay,
  getUsagePeriodKey,
  type AggregatedUsageData,
  type DailyUsage,
} from "@/lib/utils/aggregateUsage";

// Form schema
const chartFormSchema = z.object({
  timeRange: z.enum(["7d", "30d", "90d", "1y", "all", "custom"]),
  dateRange: z
    .object({
      from: z.date(),
      to: z.date().optional(),
    })
    .optional(),
  granularity: z.enum(["daily", "weekly", "monthly", "quarterly", "yearly"]),
  showPreviousPeriod: z.boolean(),
});

type ChartFormValues = z.infer<typeof chartFormSchema>;

// Helper to calculate date range from preset
function calculateDateRangeFromPreset(
  preset: string,
): { from: Date; to: Date } | undefined {
  if (preset === "all" || preset === "custom") return undefined;

  const now = new Date();

  switch (preset) {
    case "7d":
      return calculateInclusiveDateRange(7, now);
    case "30d":
      return calculateInclusiveDateRange(30, now);
    case "90d":
      return calculateInclusiveDateRange(90, now);
    case "1y":
      // A calendar year is variable-length; move one day past the prior
      // anniversary because both range endpoints are included.
      return { from: addDays(subYears(now, 1), 1), to: now };
  }
}

// Helper to format date range for display
function formatDateRange(dateRange: DateRange | undefined): string {
  if (!dateRange?.from) {
    return "Select dates";
  }

  if (dateRange.to) {
    return `${format(dateRange.from, "LLL dd, y")} - ${format(dateRange.to, "LLL dd, y")}`;
  }

  return format(dateRange.from, "LLL dd, y");
}

// Semantic color palette for dating app metrics
const defaultChartConfig = {
  matches: {
    label: "Matches",
    color: "var(--data-matches)",
  },
  swipeLikes: {
    label: "Right Swipes",
    color: "var(--data-likes)",
  },
  swipePasses: {
    label: "Left Swipes",
    color: "var(--data-passes)",
  },
  appOpens: {
    label: "App Opens",
    color: "var(--data-opens)",
  },
  messagesSent: {
    label: "Messages Sent",
    color: "var(--data-sent)",
  },
  messagesReceived: {
    label: "Messages Received",
    color: "var(--data-received)",
  },
} satisfies ChartConfig;

export type ActivityMetric = keyof typeof defaultChartConfig;

type ActivityChartProps = {
  usage: DailyUsage[];
  events: Event[];
  readonly: boolean;
  title: string;
  /** Ends the subtitle, e.g. "totals from your Tinder activity". */
  description: string;
  seriesLabels?: Partial<Record<ActivityMetric, string>>;
  tooltipLabels?: ActivityTooltipLabels;
  defaultMetrics?: ActivityMetric[];
  /** Series the data cannot provide, left out of the toggles. */
  hiddenMetrics?: ActivityMetric[];
};

/** An event's name inside the plot, cut off with an ellipsis at `room`. */
function EventLabel({
  name,
  x,
  room,
  row,
}: {
  name: string;
  x: number;
  /** Share of the plot's width before the next event. */
  room: number;
  row: number;
}) {
  const plot = usePlotArea();
  if (!plot) return null;
  return (
    <foreignObject
      x={x}
      y={plot.y + 4 + row * 16}
      width={Math.max(room * plot.width, 0)}
      height={16}
    >
      <div
        title={name}
        className="text-data-event truncate px-1.5 text-[11px] leading-4 font-medium"
      >
        {name}
      </div>
    </foreignObject>
  );
}

/** The activity chart every provider's insights page shares. */
export function ActivityChart({
  usage,
  events,
  readonly,
  title,
  description,
  seriesLabels,
  tooltipLabels,
  defaultMetrics = ["matches", "swipeLikes"],
  hiddenMetrics = [],
}: ActivityChartProps) {
  const metrics = React.useMemo(
    () =>
      entriesOf(defaultChartConfig)
        .filter(([key]) => !hiddenMetrics.includes(key))
        .map(([key, value]) => ({
          key,
          color: value.color,
          label: seriesLabels?.[key] ?? value.label,
        })),
    [seriesLabels, hiddenMetrics],
  );
  const chartConfig = React.useMemo(
    () =>
      Object.fromEntries(
        metrics.map(({ key, label, color }) => [key, { label, color }]),
      ) satisfies ChartConfig,
    [metrics],
  );
  const [visibleMetrics, setVisibleMetrics] = React.useState<Set<string>>(
    new Set(defaultMetrics.filter((key) => !hiddenMetrics.includes(key))),
  );
  const [eventDialogOpen, setEventDialogOpen] = React.useState(false);
  const isCompact = useMediaQuery("(max-width: 640px)");

  const form = useForm<ChartFormValues>({
    resolver: zodResolver(chartFormSchema),
    defaultValues: {
      timeRange: "all",
      dateRange: undefined,
      granularity: "monthly",
      showPreviousPeriod: false,
    },
  });

  const timeRange = form.watch("timeRange");
  const dateRange = form.watch("dateRange");
  const granularity = form.watch("granularity");
  const showPreviousPeriod = form.watch("showPreviousPeriod");

  // Handle timeRange changes to update dateRange automatically
  React.useEffect(() => {
    if (timeRange === "custom") {
      return; // Don't override dateRange when custom is selected
    }

    const calculatedRange = calculateDateRangeFromPreset(timeRange);
    form.setValue("dateRange", calculatedRange);
  }, [timeRange, form]);

  // Aggregate current period data
  const currentData = React.useMemo(() => {
    if (!usage?.length) return [];

    const toDate = dateRange?.to ?? dateRange?.from ?? new Date();
    const fromDate = dateRange?.from ?? new Date(0);

    const filtered = dateRange?.from
      ? filterUsageByDateRange(usage, fromDate, toDate)
      : usage;

    const aggregated = aggregateUsageData(filtered, granularity);
    return dateRange?.from
      ? fillUsagePeriodRange(aggregated, granularity, fromDate, toDate)
      : aggregated;
  }, [usage, granularity, dateRange]);

  // Aggregate previous period data
  const previousData = React.useMemo(() => {
    if (!showPreviousPeriod || !dateRange?.from || !usage?.length) {
      return [];
    }

    const toDate = dateRange.to ?? dateRange.from;
    const previousPeriod = calculatePreviousPeriod(dateRange.from, toDate);

    const filtered = filterUsageByDateRange(
      usage,
      previousPeriod.from,
      previousPeriod.to,
    );

    const aggregated = aggregateUsageData(
      alignUsageToComparisonPeriod(
        filtered,
        previousPeriod.from,
        dateRange.from,
      ),
      granularity,
    );
    return fillUsagePeriodRange(
      aggregated,
      granularity,
      dateRange.from,
      toDate,
    );
  }, [usage, granularity, dateRange, showPreviousPeriod]);

  // Helper to convert event date to period display format
  const dateToPeriodDisplay = React.useCallback(
    (date: Date): string => getUsagePeriodDisplay(date, granularity),
    [granularity],
  );

  // Helper to convert event date to period key (matches chartData period values)
  const dateToPeriodKey = React.useCallback(
    (date: Date): string => getUsagePeriodKey(date, granularity),
    [granularity],
  );

  // Merge current and previous data for chart
  const chartData = React.useMemo(() => {
    const periodMap = new Map<
      string,
      AggregatedUsageData & { prev?: AggregatedUsageData }
    >();

    const previousByPeriod = new Map(
      previousData.map((item) => [item.period, item]),
    );

    currentData.forEach((item) => {
      periodMap.set(item.period, {
        ...item,
        prev: previousByPeriod.get(item.period),
      });
    });

    // A current window can have no activity in a bucket where its prior window
    // did. Keep that bucket on the target calendar without adding to totals.
    previousData.forEach((item) => {
      if (periodMap.has(item.period)) return;
      periodMap.set(item.period, {
        period: item.period,
        periodDisplay: item.periodDisplay,
        matches: 0,
        swipeLikes: 0,
        swipePasses: 0,
        appOpens: 0,
        messagesSent: 0,
        messagesReceived: 0,
        swipesCombined: 0,
        matchRate: 0,
        likeRatio: 0,
        prev: item,
      });
    });

    const currentPeriodKeys = Array.from(periodMap.keys()).sort();
    const firstCurrentPeriod = currentPeriodKeys[0];
    const lastCurrentPeriod = currentPeriodKeys.at(-1);
    const fallsInsideCurrentPeriod = (key: string | null): key is string =>
      key !== null &&
      firstCurrentPeriod !== undefined &&
      lastCurrentPeriod !== undefined &&
      key >= firstCurrentPeriod &&
      key <= lastCurrentPeriod;

    // Add placeholder periods for events that fall outside existing data
    // This allows Recharts to position reference lines/areas correctly
    events.forEach((event) => {
      const startDate = new Date(event.startDate);
      const endDate = event.endDate ? new Date(event.endDate) : null;

      const startPeriodKey = dateToPeriodKey(startDate);
      const endPeriodKey = endDate ? dateToPeriodKey(endDate) : null;
      const startPeriodDisplay = dateToPeriodDisplay(startDate);
      const endPeriodDisplay = endDate ? dateToPeriodDisplay(endDate) : null;

      // Add start period if missing
      if (
        fallsInsideCurrentPeriod(startPeriodKey) &&
        startPeriodDisplay &&
        !periodMap.has(startPeriodKey)
      ) {
        periodMap.set(startPeriodKey, {
          period: startPeriodKey,
          periodDisplay: startPeriodDisplay,
          matches: 0,
          swipeLikes: 0,
          swipePasses: 0,
          appOpens: 0,
          messagesSent: 0,
          messagesReceived: 0,
          swipesCombined: 0,
          matchRate: 0,
          likeRatio: 0,
        });
      }

      // Add end period if missing
      if (
        fallsInsideCurrentPeriod(endPeriodKey) &&
        endPeriodDisplay &&
        !periodMap.has(endPeriodKey)
      ) {
        periodMap.set(endPeriodKey, {
          period: endPeriodKey,
          periodDisplay: endPeriodDisplay,
          matches: 0,
          swipeLikes: 0,
          swipePasses: 0,
          appOpens: 0,
          messagesSent: 0,
          messagesReceived: 0,
          swipesCombined: 0,
          matchRate: 0,
          likeRatio: 0,
        });
      }
    });

    return Array.from(periodMap.values())
      .map((item) => ({
        ...item,
        prevMatches: item.prev?.matches ?? 0,
        prevSwipeLikes: item.prev?.swipeLikes ?? 0,
        prevSwipePasses: item.prev?.swipePasses ?? 0,
        prevAppOpens: item.prev?.appOpens ?? 0,
        prevMessagesSent: item.prev?.messagesSent ?? 0,
        prevMessagesReceived: item.prev?.messagesReceived ?? 0,
      }))
      .sort((a, b) => a.period.localeCompare(b.period));
  }, [currentData, previousData, events, dateToPeriodDisplay, dateToPeriodKey]);

  const periodLabelMap = React.useMemo(
    () => new Map(chartData.map((item) => [item.period, item.periodDisplay])),
    [chartData],
  );

  // Calculate period totals for metric cards
  const periodTotals = React.useMemo(() => {
    return currentData.reduce(
      (acc, item) => ({
        matches: acc.matches + item.matches,
        swipeLikes: acc.swipeLikes + item.swipeLikes,
        swipePasses: acc.swipePasses + item.swipePasses,
        appOpens: acc.appOpens + item.appOpens,
        messagesSent: acc.messagesSent + item.messagesSent,
        messagesReceived: acc.messagesReceived + item.messagesReceived,
      }),
      {
        matches: 0,
        swipeLikes: 0,
        swipePasses: 0,
        appOpens: 0,
        messagesSent: 0,
        messagesReceived: 0,
      },
    );
  }, [currentData]);

  const toggleMetric = (metric: string) => {
    setVisibleMetrics((prev) => {
      const next = new Set(prev);
      if (next.has(metric)) {
        if (next.size > 1) next.delete(metric);
      } else {
        next.add(metric);
      }
      return next;
    });
  };

  // Filter and format events for the current date range
  const visibleEvents = React.useMemo(() => {
    if (!events.length || !chartData.length) return [];

    const firstDataPoint = chartData[0];
    const lastDataPoint = chartData[chartData.length - 1];

    if (!firstDataPoint || !lastDataPoint) return [];

    const mappedEvents = events
      .map((event) => {
        const startDate = new Date(event.startDate);
        const endDate = event.endDate ? new Date(event.endDate) : null;

        const startPeriodKey = dateToPeriodKey(startDate);
        const endPeriodKey = endDate ? dateToPeriodKey(endDate) : null;

        return {
          ...event,
          startPeriodKey,
          endPeriodKey,
        };
      })
      .filter((event) => {
        // Only show events that have a valid start period
        if (!event.startPeriodKey) return false;

        const eventEndPeriod = event.endPeriodKey ?? event.startPeriodKey;
        return (
          event.startPeriodKey <= lastDataPoint.period &&
          eventEndPeriod >= firstDataPoint.period
        );
      });

    // Where each event starts, in periods from the chart's left edge: a span at
    // the edge of its first period, a single day in the middle of it.
    const periodIndex = new Map(chartData.map((d, i) => [d.period, i]));
    const placed = mappedEvents.map((event) => ({
      ...event,
      start:
        (periodIndex.get(event.startPeriodKey) ?? 0) +
        (event.endPeriodKey && event.endPeriodKey !== event.startPeriodKey
          ? 0
          : 0.5),
    }));

    // A label stops where the next event starts. Events that start in the same
    // period have no room beside each other, so their labels stack.
    return placed.map((event, i) => {
      const next = Math.min(
        chartData.length,
        ...placed
          .filter((o) => o.startPeriodKey > event.startPeriodKey)
          .map((o) => o.start),
      );
      return {
        ...event,
        labelRoom: (next - event.start) / chartData.length,
        labelRow: placed
          .slice(0, i)
          .filter((o) => o.startPeriodKey === event.startPeriodKey).length,
      };
    });
  }, [events, chartData, dateToPeriodKey]);

  if (!usage?.length) {
    return (
      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>No usage data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <Card className="overflow-hidden shadow-lg transition-shadow duration-300 hover:shadow-xl">
        <CardHeader className="space-y-5 px-4 sm:space-y-6 sm:px-6">
          {/* One row when the card is wide enough. Otherwise the two selects
              drop below the title and the button keeps the top right corner. */}
          <div
            className={cn(
              "grid grid-cols-[1fr_auto] items-start gap-x-2 gap-y-4",
              !readonly && "@[44rem]/card-header:grid-cols-[1fr_auto_auto]",
            )}
          >
            <div className="min-w-0 space-y-1">
              <CardTitle>{title}</CardTitle>
              <CardDescription>
                {granularity.charAt(0).toUpperCase() + granularity.slice(1)}{" "}
                {description}
              </CardDescription>
            </div>
            <FormProvider {...form}>
              <div
                className={cn(
                  "order-last col-span-full grid grid-cols-2 gap-2 sm:flex",
                  readonly
                    ? "@xl/card-header:order-none @xl/card-header:col-auto"
                    : "@[44rem]/card-header:order-none @[44rem]/card-header:col-auto",
                )}
              >
                {/* Granularity */}
                <Controller
                  control={form.control}
                  name="granularity"
                  render={({ field, fieldState }) => (
                    <Field
                      className="min-w-0 sm:w-auto"
                      data-invalid={fieldState.invalid}
                    >
                      <GranularitySelector
                        className="w-full sm:w-[140px]"
                        value={field.value}
                        onChange={field.onChange}
                      />
                    </Field>
                  )}
                />

                {/* Time Range */}
                <Controller
                  control={form.control}
                  name="timeRange"
                  render={({ field, fieldState }) => (
                    <Field
                      className="min-w-0 sm:w-auto"
                      data-invalid={fieldState.invalid}
                    >
                      <SelectRoot
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id={field.name}
                          aria-invalid={fieldState.invalid}
                          className="w-full sm:w-[140px]"
                          aria-label="Select time range"
                        >
                          <SelectValue placeholder="Select range">
                            {
                              {
                                "7d": "Last 7 days",
                                "30d": "Last 30 days",
                                "90d": "Last 90 days",
                                "1y": "Last year",
                                all: "All time",
                                custom: "Custom",
                              }[field.value]
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="7d">Last 7 days</SelectItem>
                          <SelectItem value="30d">Last 30 days</SelectItem>
                          <SelectItem value="90d">Last 90 days</SelectItem>
                          <SelectItem value="1y">Last year</SelectItem>
                          <SelectItem value="all">All time</SelectItem>
                          <SelectItem value="custom">Custom</SelectItem>
                        </SelectContent>
                      </SelectRoot>
                    </Field>
                  )}
                />
              </div>
            </FormProvider>
            {!readonly && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setEventDialogOpen(true)}
              >
                <Plus />
                Add event
              </Button>
            )}
          </div>

          {timeRange === "custom" && (
            <FormProvider {...form}>
              <Controller
                control={form.control}
                name="dateRange"
                render={({ field, fieldState }) => (
                  <Field className="min-w-0" data-invalid={fieldState.invalid}>
                    <Popover>
                      <PopoverTrigger
                        render={
                          <Button
                            type="button"
                            variant="outline"
                            id={field.name}
                            aria-invalid={fieldState.invalid}
                            className={cn(
                              "w-full min-w-0 justify-start pl-3 text-left font-normal sm:w-[240px]",
                              !field.value?.from && "text-muted-foreground",
                            )}
                          >
                            {formatDateRange(field.value)}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        }
                      />
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="range"
                          defaultMonth={field.value?.from}
                          selected={field.value}
                          onSelect={field.onChange}
                          numberOfMonths={2}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </Field>
                )}
              />
            </FormProvider>
          )}

          {/* Previous Period Toggle */}
          {dateRange?.from && (
            <FormProvider {...form}>
              <Controller
                control={form.control}
                name="showPreviousPeriod"
                render={({ field, fieldState }) => (
                  <Field
                    orientation="horizontal"
                    data-invalid={fieldState.invalid}
                  >
                    <Switch
                      id={field.name}
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-invalid={fieldState.invalid}
                    />
                    <Label htmlFor={field.name} className="cursor-pointer">
                      Compare with previous period
                    </Label>
                  </Field>
                )}
              />
            </FormProvider>
          )}

          {/* Metric Toggle Pills */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {metrics.map(({ key, ...config }) => {
              const isVisible = visibleMetrics.has(key);
              const total = periodTotals[key];
              return (
                <button
                  key={key}
                  onClick={() => toggleMetric(key)}
                  aria-pressed={isVisible}
                  className={cn(
                    "grid min-w-0 grid-cols-[auto_1fr] items-center gap-x-1.5 gap-y-0.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-all duration-200 sm:flex sm:gap-2 sm:rounded-full sm:px-4 sm:text-sm",
                    isVisible
                      ? "dark:text-foreground bg-[var(--metric-color)] text-white shadow-md dark:bg-[color-mix(in_srgb,var(--metric-color)_16%,var(--card))] dark:ring-1 dark:ring-[var(--metric-color)]"
                      : "bg-muted text-muted-foreground hover:bg-muted/80",
                  )}
                  style={{ "--metric-color": config.color }}
                >
                  <div
                    className={cn(
                      "h-3 w-3 rounded-full",
                      isVisible &&
                        "border-2 border-white/40 bg-white dark:border-0 dark:bg-[var(--metric-color)]",
                    )}
                    style={{
                      backgroundColor: isVisible ? undefined : config.color,
                    }}
                  />
                  <span>{config.label}</span>
                  <span className="col-start-2 tabular-nums">
                    {total.toLocaleString()}
                  </span>
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent className="px-2 pt-2 sm:px-6 sm:pt-6 sm:pr-6">
          {chartData.length === 0 ? (
            // Empty State
            <div className="flex min-h-[400px] flex-col items-center justify-center space-y-4 text-center">
              <div className="bg-muted rounded-full p-4">
                <BarChart3 className="text-muted-foreground h-8 w-8" />
              </div>
              <div className="space-y-2">
                <h3 className="text-foreground text-lg font-semibold">
                  No activity in this timeframe
                </h3>
                <p className="text-muted-foreground max-w-sm text-sm">
                  There&apos;s no data to display for the selected time range.
                  Try adjusting your filters or selecting a different period.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => form.setValue("timeRange", "all")}
                  className="gap-2"
                >
                  <CalendarIconOutline className="h-4 w-4" />
                  View All Time
                </Button>
                {timeRange !== "30d" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => form.setValue("timeRange", "30d")}
                  >
                    Last 30 Days
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <ChartContainer
              config={chartConfig}
              className="aspect-auto h-[300px] w-full min-w-0 sm:h-[400px]"
            >
              <ComposedChart
                accessibilityLayer
                data={chartData}
                margin={
                  isCompact
                    ? { top: 8, right: 2, bottom: 0, left: -18 }
                    : undefined
                }
              >
                <CartesianGrid vertical={false} strokeDasharray="3 3" />
                <XAxis
                  dataKey="period"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={32}
                  tickFormatter={(value: string) =>
                    periodLabelMap.get(value) ?? value
                  }
                />
                <YAxis tickLine={false} axisLine={false} tickMargin={8} />
                <ChartTooltip
                  content={
                    <ActivityTooltipContent
                      visibleMetrics={visibleMetrics}
                      labels={tooltipLabels}
                    />
                  }
                />

                {/* Current Period - Stacked Bars */}
                {visibleMetrics.has("swipeLikes") && (
                  <Bar
                    dataKey="swipeLikes"
                    stackId="swipes"
                    fill="var(--color-swipeLikes)"
                    radius={[0, 0, 0, 0]}
                  />
                )}
                {visibleMetrics.has("swipePasses") && (
                  <Bar
                    dataKey="swipePasses"
                    stackId="swipes"
                    fill="var(--color-swipePasses)"
                    radius={[4, 4, 0, 0]}
                  />
                )}

                {/* Current Period - Lines */}
                {visibleMetrics.has("matches") && (
                  <Line
                    dataKey="matches"
                    type="monotone"
                    stroke="var(--color-matches)"
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                {visibleMetrics.has("appOpens") && (
                  <Line
                    dataKey="appOpens"
                    type="monotone"
                    stroke="var(--color-appOpens)"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
                {visibleMetrics.has("messagesSent") && (
                  <Line
                    dataKey="messagesSent"
                    type="monotone"
                    stroke="var(--color-messagesSent)"
                    strokeWidth={2}
                    dot={false}
                  />
                )}
                {visibleMetrics.has("messagesReceived") && (
                  <Line
                    dataKey="messagesReceived"
                    type="monotone"
                    stroke="var(--color-messagesReceived)"
                    strokeWidth={2}
                    dot={false}
                  />
                )}

                {/* Previous Period - Dashed Lines */}
                {showPreviousPeriod && visibleMetrics.has("matches") && (
                  <Line
                    dataKey="prevMatches"
                    type="monotone"
                    stroke="var(--color-matches)"
                    strokeWidth={2}
                    strokeOpacity={0.4}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
                {showPreviousPeriod && visibleMetrics.has("swipeLikes") && (
                  <Line
                    dataKey="prevSwipeLikes"
                    type="monotone"
                    stroke="var(--color-swipeLikes)"
                    strokeWidth={2}
                    strokeOpacity={0.4}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
                {showPreviousPeriod && visibleMetrics.has("swipePasses") && (
                  <Line
                    dataKey="prevSwipePasses"
                    type="monotone"
                    stroke="var(--color-swipePasses)"
                    strokeWidth={2}
                    strokeOpacity={0.4}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
                {showPreviousPeriod && visibleMetrics.has("appOpens") && (
                  <Line
                    dataKey="prevAppOpens"
                    type="monotone"
                    stroke="var(--color-appOpens)"
                    strokeWidth={2}
                    strokeOpacity={0.4}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
                {showPreviousPeriod && visibleMetrics.has("messagesSent") && (
                  <Line
                    dataKey="prevMessagesSent"
                    type="monotone"
                    stroke="var(--color-messagesSent)"
                    strokeWidth={2}
                    strokeOpacity={0.4}
                    strokeDasharray="5 5"
                    dot={false}
                  />
                )}
                {showPreviousPeriod &&
                  visibleMetrics.has("messagesReceived") && (
                    <Line
                      dataKey="prevMessagesReceived"
                      type="monotone"
                      stroke="var(--color-messagesReceived)"
                      strokeWidth={2}
                      strokeOpacity={0.4}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                  )}

                {/* Event Overlays */}
                {visibleEvents.map((event) => {
                  if (!event.startPeriodKey) return null;

                  const label = isCompact
                    ? undefined
                    : ({ viewBox }: { viewBox?: { x?: number } }) => (
                        <EventLabel
                          name={event.name}
                          x={viewBox?.x ?? 0}
                          room={event.labelRoom}
                          row={event.labelRow}
                        />
                      );

                  if (
                    event.endPeriodKey &&
                    event.endPeriodKey !== event.startPeriodKey
                  ) {
                    return (
                      <ReferenceArea
                        key={event.id}
                        x1={event.startPeriodKey}
                        x2={event.endPeriodKey}
                        fill="var(--data-event)"
                        fillOpacity={0.08}
                        label={label}
                      />
                    );
                  } else {
                    return (
                      <ReferenceLine
                        key={event.id}
                        x={event.startPeriodKey}
                        stroke="var(--data-event)"
                        strokeWidth={1.5}
                        strokeDasharray="4 4"
                        label={label}
                      />
                    );
                  }
                })}
              </ComposedChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      {/* Add Event Dialog */}
      {!readonly && (
        <AddEventDialog
          open={eventDialogOpen}
          onOpenChange={setEventDialogOpen}
        />
      )}
    </>
  );
}
