import { useId, useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/components/ui/lib/utils";
import {
  calculateStageWidth,
  createTransitionPath,
  calculateBubbleDimensions,
} from "./funnel-path-utils";
import { getFunnelColors, type FunnelVariant } from "./funnel-colors";

interface StageData {
  id: string;
  value: number;
  label: string;
  labelPosition: "left" | "right" | "below" | "above";
  x: number; // X position in SVG coordinates
  y: number; // Y position in SVG coordinates
  showPath: boolean; // Whether to show connecting path to previous stage
  prevStageX?: number; // X position of previous stage
  prevStageHalfWidth?: number; // Half-width of previous stage for path calculation
  isDropout?: boolean; // Dropout stages have lower opacity
  dropoutSide?: "left" | "right"; // Which side the dropout text appears
  note?: string; // Small caption under the label (e.g. estimate provenance)
}

interface GlobalMeta {
  combinedSwipesTotal: number;
  swipePassesTotal: number;
  swipeLikesTotal: number;
  matchesTotal: number;
  conversationsWithMessages: number;
  /** AI-estimated two-way conversations; null until the estimate is ready. */
  realConversations: number | null;
  /** Of those, the ones that made plans or left the app. */
  madePlans: number | null;
}

/** What the owner says came of it. */
interface Outcomes {
  dates: number;
  relationships: number;
  sexualEncounters: number;
}

interface TinderInsightsFunnelSVGProps {
  globalMeta: GlobalMeta;
  outcomes: Outcomes;
  variant: FunnelVariant;
  theme: "light" | "dark";
  /** Starts the top bubble; a visitor's page is not about "you". */
  headline?: string;
  /** Spreads the rows to fill a flex-column parent taller than the chart. */
  fillHeight?: boolean;
  /** Hints at the real-chats stage before its AI estimate exists. */
  pendingRealChats?: "idle" | "running";
}

export function TinderInsightsFunnelSVG({
  globalMeta,
  outcomes: { dates, relationships, sexualEncounters },
  variant,
  theme,
  headline = "You swiped",
  fillHeight = false,
  pendingRealChats,
}: TinderInsightsFunnelSVGProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameRatio, setFrameRatio] = useState(0);
  const [textWidths, setTextWidths] = useState<Record<string, number>>({});
  const instanceId = useId().replace(/:/g, "");
  const backgroundId = `funnel-background-${instanceId}`;
  const dropoutId = `funnel-dropout-${instanceId}`;
  const pendingId = `funnel-pending-${instanceId}`;
  const shadowId = `funnel-shadow-${instanceId}`;
  // Get theme-appropriate colors with variant
  const colors = getFunnelColors(theme, variant);

  // SVG coordinate system
  const viewBoxWidth = 1000;
  const centerX = viewBoxWidth / 2;
  const maxWidth = 320; // Maximum width for widest stage
  const combinedSwipesTotal =
    (globalMeta.swipeLikesTotal ?? 0) + (globalMeta.swipePassesTotal ?? 0);
  const noMatchRecordTotal = Math.max(
    (globalMeta.swipeLikesTotal ?? 0) - (globalMeta.matchesTotal ?? 0),
    0,
  );
  const noMessageRecordTotal = Math.max(
    (globalMeta.matchesTotal ?? 0) -
      (globalMeta.conversationsWithMessages ?? 0),
    0,
  );
  const realConversations = globalMeta.realConversations;
  const hasRealConversations = realConversations !== null;
  const notRealConversationTotal = hasRealConversations
    ? Math.max(
        (globalMeta.conversationsWithMessages ?? 0) - realConversations,
        0,
      )
    : 0;
  const madePlans = hasRealConversations ? globalMeta.madePlans : null;
  const aiRows = (hasRealConversations ? 1 : 0) + (madePlans !== null ? 1 : 0);
  // Rows sit `stageSpacing` apart, more when there is height to fill.
  const firstRowY = 300;
  const hasLaterOutcomes = dates > 0 && relationships + sexualEncounters > 0;
  const lastRow = 3 + aiRows + (dates > 0 ? 1 : 0) + (hasLaterOutcomes ? 1 : 0);
  // 40 above the first bubble; the last bubble, its label and a gutter below.
  // Reported outcomes already take the place the pending stage would hang in.
  const showsPending = !!pendingRealChats && dates === 0;
  const heightFor = (spacing: number) =>
    40 + lastRow * spacing + (showsPending ? 266 : 176);
  const stageSpacing = fillHeight
    ? Math.min(
        Math.max((frameRatio * viewBoxWidth - heightFor(0)) / lastRow, 256),
        420,
      )
    : 256;
  const rowY = (row: number) => firstRowY + row * stageSpacing;
  // Rows below "messaged records" shift down for what the AI found.
  const rowShift = aiRows * stageSpacing;
  const maxValue = combinedSwipesTotal || 1; // Avoid division by zero

  useLayoutEffect(() => {
    const frame = frameRef.current;
    if (!fillHeight || !frame) return;
    const observer = new ResizeObserver(() => {
      if (frame.clientWidth > 0) {
        setFrameRatio(frame.clientHeight / frame.clientWidth);
      }
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [fillHeight]);

  useLayoutEffect(() => {
    let active = true;
    const measure = () => {
      if (!active || !svgRef.current) return;
      const widths: Record<string, number> = {};
      svgRef.current
        .querySelectorAll<SVGTextElement>("[data-bubble-text]")
        .forEach((text) => {
          const id = text.dataset.bubbleText;
          if (id !== undefined) widths[id] = text.getComputedTextLength();
        });
      setTextWidths((previous) =>
        Object.keys(widths).length === Object.keys(previous).length &&
        Object.entries(widths).every(
          ([id, width]) => Math.abs(width - (previous[id] ?? 0)) < 0.5,
        )
          ? previous
          : widths,
      );
    };
    measure();
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
    };
  }, [
    combinedSwipesTotal,
    globalMeta.swipeLikesTotal,
    globalMeta.matchesTotal,
    globalMeta.conversationsWithMessages,
    realConversations,
    dates,
    relationships,
    sexualEncounters,
  ]);

  // Calculate viewBox dimensions based on content
  // For shareable variant: include space for title (225) and footer (1970)
  // For neutral variant: tighter bounds around actual content
  const getViewBoxParams = () => {
    if (variant === "shareable") {
      return { startY: 0, height: 2000 + rowShift };
    }
    // For neutral variant, crop top and bottom whitespace
    return { startY: firstRowY - 40, height: heightFor(stageSpacing) };
  };
  const { startY: viewBoxStartY, height: viewBoxHeight } = getViewBoxParams();

  // Calculate widths for all stages
  const totalSwipesWidth = calculateStageWidth(
    combinedSwipesTotal,
    maxValue,
    maxWidth,
  );
  const _leftSwipesWidth = calculateStageWidth(
    globalMeta.swipePassesTotal ?? 0,
    maxValue,
    maxWidth,
  );
  const rightSwipesWidth = calculateStageWidth(
    globalMeta.swipeLikesTotal ?? 0,
    maxValue,
    maxWidth,
  );
  const matchesWidth = calculateStageWidth(
    globalMeta.matchesTotal ?? 0,
    maxValue,
    maxWidth,
  );
  const chatsWidth = calculateStageWidth(
    globalMeta.conversationsWithMessages ?? 0,
    maxValue,
    maxWidth,
  );

  // Build stage data array
  const stages: StageData[] = [];

  // Row 0: Total Swipes (just the title bubble)
  const totalSwipesX = centerX;
  const totalSwipesY = rowY(0);
  stages.push({
    id: "total-swipes",
    value: combinedSwipesTotal,
    label: headline,
    labelPosition: "above",
    x: totalSwipesX,
    y: totalSwipesY,
    showPath: false,
  });

  // Row 1: Left Swipes (dropout) and Right Swipes
  const leftSwipesX = 300;
  const rightSwipesX = 700;
  const row1Y = rowY(1);

  stages.push({
    id: "left-swipes",
    value: globalMeta.swipePassesTotal ?? 0,
    label: "left swipes",
    labelPosition: "left",
    x: leftSwipesX,
    y: row1Y,
    showPath: true,
    prevStageX: totalSwipesX,
    prevStageHalfWidth: totalSwipesWidth / 2,
    isDropout: true,
    dropoutSide: "left",
  });

  stages.push({
    id: "right-swipes",
    value: globalMeta.swipeLikesTotal ?? 0,
    label: "right swipes",
    labelPosition: "right",
    x: rightSwipesX,
    y: row1Y,
    showPath: true,
    prevStageX: totalSwipesX,
    prevStageHalfWidth: totalSwipesWidth / 2,
  });

  // Matches/right swipes and exported messages come from separate aggregate
  // ledgers. The off-path values below describe records missing from the next
  // exported stage. They are bounded at zero and avoid causal outcome labels.
  // Row 2: match records and right swipes without a match record
  const matchesX = 550;
  const noMatchRecordX = 800;
  const row2Y = rowY(2);

  stages.push({
    id: "matches",
    value: globalMeta.matchesTotal ?? 0,
    label: "matches",
    labelPosition: "left",
    x: matchesX,
    y: row2Y,
    showPath: true,
    prevStageX: rightSwipesX,
    prevStageHalfWidth: rightSwipesWidth / 2,
  });

  if (noMatchRecordTotal > 0) {
    stages.push({
      id: "no-match-record",
      value: noMatchRecordTotal,
      label: "no match",
      labelPosition: "right",
      x: noMatchRecordX,
      y: row2Y,
      showPath: true,
      prevStageX: rightSwipesX,
      prevStageHalfWidth: rightSwipesWidth / 2,
      isDropout: true,
      dropoutSide: "right",
    });
  }

  // Row 3: message records and matches without a message record
  const chatsX = 400;
  const noMessageRecordX = 620;
  const row3Y = rowY(3);

  stages.push({
    id: "chats",
    value: globalMeta.conversationsWithMessages ?? 0,
    label: "messages",
    labelPosition: "left",
    x: chatsX,
    y: row3Y,
    showPath: true,
    prevStageX: matchesX,
    prevStageHalfWidth: matchesWidth / 2,
  });

  if (noMessageRecordTotal > 0) {
    stages.push({
      id: "no-message-record",
      value: noMessageRecordTotal,
      label: "you didn’t write",
      labelPosition: "right",
      x: noMessageRecordX,
      y: row3Y,
      showPath: true,
      prevStageX: matchesX,
      prevStageHalfWidth: matchesWidth / 2,
      isDropout: true,
      dropoutSide: "right",
    });
  }

  // Row 4: chats where the AI judged that both people took part. Labelled as
  // an estimate wherever it appears.
  const realConversationsX = 320;
  const realConversationsWidth = calculateStageWidth(
    realConversations ?? 0,
    maxValue,
    maxWidth,
  );
  if (hasRealConversations) {
    const row4Y = rowY(4);
    stages.push({
      id: "real-conversations",
      value: realConversations,
      label: "real chats",
      note: "AI estimate",
      labelPosition: "left",
      x: realConversationsX,
      y: row4Y,
      showPath: true,
      prevStageX: chatsX,
      prevStageHalfWidth: chatsWidth / 2,
    });
    if (notRealConversationTotal > 0) {
      stages.push({
        id: "not-real-conversation",
        value: notRealConversationTotal,
        label: "one-sided or unclear",
        labelPosition: "right",
        x: 600,
        y: row4Y,
        showPath: true,
        prevStageX: chatsX,
        prevStageHalfWidth: chatsWidth / 2,
        isDropout: true,
        dropoutSide: "right",
      });
    }
  }

  // Row 5: real chats that led somewhere, from the same AI run.
  const madePlansX = 370;
  if (realConversations !== null && madePlans !== null) {
    const row5Y = rowY(5);
    const from = {
      y: row5Y,
      showPath: true,
      prevStageX: realConversationsX,
      prevStageHalfWidth: realConversationsWidth / 2,
    };
    stages.push({
      ...from,
      id: "made-plans",
      value: madePlans,
      label: "made plans\nor left the app",
      note: "AI estimate",
      labelPosition: "left",
      x: madePlansX,
    });
    if (realConversations > madePlans) {
      stages.push({
        ...from,
        id: "faded-out",
        value: realConversations - madePlans,
        label: "no clear plans",
        labelPosition: "right",
        x: 640,
        isDropout: true,
        dropoutSide: "right",
      });
    }
  }

  // Self-reported outcome counts can overlap (for example, a relationship can
  // also be a sexual encounter), so they are displayed without residuals.
  // Next row: reported dates - only if custom data exists
  if (dates > 0) {
    const datesWidth = calculateStageWidth(dates, maxValue, maxWidth);
    const datesX = 300;
    const datesY = rowY(4) + rowShift;

    stages.push({
      id: "dates",
      value: dates,
      label: "dates",
      labelPosition: "left",
      x: datesX,
      y: datesY,
      showPath: true,
      ...(madePlans !== null
        ? {
            prevStageX: madePlansX,
            prevStageHalfWidth:
              calculateStageWidth(madePlans, maxValue, maxWidth) / 2,
          }
        : hasRealConversations
          ? {
              prevStageX: realConversationsX,
              prevStageHalfWidth: realConversationsWidth / 2,
            }
          : { prevStageX: chatsX, prevStageHalfWidth: chatsWidth / 2 }),
    });

    // Last row: independently reported outcomes
    const relationshipsX = 200;
    const sexualEncountersX = 450;
    const row5Y = rowY(5) + rowShift;

    if (hasLaterOutcomes) {
      stages.push({
        id: "relationships",
        value: relationships,
        label: "relationships",
        labelPosition: "below",
        x: relationshipsX,
        y: row5Y,
        showPath: true,
        prevStageX: datesX,
        prevStageHalfWidth: datesWidth / 2,
      });

      stages.push({
        id: "sexual-encounters",
        value: sexualEncounters,
        label: "sexual encounters",
        labelPosition: "below",
        x: sexualEncountersX,
        y: row5Y,
        showPath: true,
        prevStageX: datesX,
        prevStageHalfWidth: datesWidth / 2,
      });
    }
  }

  return (
    <div
      ref={frameRef}
      className={cn(
        "relative w-full overflow-hidden",
        fillHeight ? "shrink-0 grow" : "rounded-lg",
      )}
    >
      {/* Holds the chart's own height, so the SVG can fill what is added. */}
      {fillHeight && (
        <div style={{ aspectRatio: `${viewBoxWidth} / ${heightFor(256)}` }} />
      )}
      <svg
        ref={svgRef}
        viewBox={`0 ${viewBoxStartY} ${viewBoxWidth} ${viewBoxHeight}`}
        className={fillHeight ? "absolute inset-0 size-full" : "h-auto w-full"}
        role="img"
        aria-label="Your Tinder swipes, matches, chats and dates"
        style={{
          maxHeight: fillHeight ? undefined : "1200px",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <desc>
          {combinedSwipesTotal.toLocaleString()} swipes,{" "}
          {globalMeta.matchesTotal.toLocaleString()} matches and{" "}
          {globalMeta.conversationsWithMessages.toLocaleString()} matches with
          messages.
          {hasRealConversations
            ? ` AI estimates that both of you wrote in ${realConversations.toLocaleString()} of them.`
            : ""}
          {madePlans !== null
            ? ` ${madePlans.toLocaleString()} of those made plans or left the app.`
            : ""}
        </desc>

        <defs>
          {/* Background gradient - SwipeStats subtle rose */}
          <linearGradient id={backgroundId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={colors.bgGradientStart} />
            <stop offset="100%" stopColor={colors.bgGradientEnd} />
          </linearGradient>

          {/* Rose gradient for dropout paths */}
          <linearGradient id={dropoutId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="30%" stopColor={colors.pathDropoutGradientStart} />
            <stop offset="100%" stopColor={colors.pathDropoutGradientEnd} />
          </linearGradient>

          {/* The stage the AI fills in, fading out until it has */}
          <linearGradient id={pendingId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop
              offset="0%"
              stopColor={
                pendingRealChats === "running"
                  ? "var(--primary)"
                  : colors.pathMain
              }
            />
            <stop
              offset="100%"
              stopColor={
                pendingRealChats === "running"
                  ? "var(--primary)"
                  : colors.pathMain
              }
              stopOpacity="0.15"
            />
          </linearGradient>

          {/* Drop shadow for bubbles */}
          <filter id={shadowId} x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="3"
              floodColor={colors.bubbleShadowColor}
            />
          </filter>
        </defs>

        {/* Background */}
        <rect
          x="0"
          y={viewBoxStartY}
          width={viewBoxWidth}
          height={viewBoxHeight}
          fill={`url(#${backgroundId})`}
        />

        {/* Title at top - only show in shareable variant */}
        {variant === "shareable" && (
          <text
            x={centerX}
            y="225"
            fill={colors.textTitle}
            fontSize="32"
            fontWeight="bold"
            textAnchor="middle"
          >
            Your Tinder Insights
          </text>
        )}

        {showsPending && (
          <g
            className={cn(
              pendingRealChats === "running" && "motion-safe:animate-pulse",
            )}
          >
            {[
              { x: 340, label: "real chats", side: -1 },
              { x: 600, label: "one-sided or unclear", side: 1 },
            ].map(({ x, label, side }) => (
              <g key={label} transform={`translate(${x},${rowY(3) + 194})`}>
                <path
                  d={createTransitionPath(chatsX, chatsWidth / 2, x, 5, 138)}
                  fill={`url(#${pendingId})`}
                />
                <g
                  fill={colors.textDropout}
                  opacity={colors.textDropoutOpacity}
                  fontSize="30"
                >
                  <text y="42" textAnchor="middle" fontWeight="bold">
                    ?
                  </text>
                  <text
                    x={side * 28}
                    y="42"
                    textAnchor={side < 0 ? "end" : "start"}
                  >
                    {label}
                  </text>
                </g>
              </g>
            ))}
          </g>
        )}

        {/* Render paths first (so they appear behind bubbles) */}
        {stages.map((stage) => {
          const stageHalfWidth =
            calculateStageWidth(stage.value ?? 0, maxValue, maxWidth) / 2;

          if (
            !stage.showPath ||
            stage.prevStageX === undefined ||
            stage.prevStageHalfWidth === undefined
          ) {
            return null;
          }

          return (
            <g
              key={`${stage.id}-path`}
              transform={`translate(${stage.x},${stage.y})`}
            >
              <path
                d={createTransitionPath(
                  stage.prevStageX,
                  stage.prevStageHalfWidth,
                  stage.x,
                  stageHalfWidth,
                  stageSpacing,
                )}
                fill={stage.isDropout ? `url(#${dropoutId})` : colors.pathMain}
                opacity={
                  stage.isDropout
                    ? colors.pathDropoutOpacity
                    : colors.pathMainOpacity
                }
              />
            </g>
          );
        })}

        {/* Render bubbles and text on top */}
        {stages.map((stage) => {
          const isTopBubble = stage.labelPosition === "above";
          const stageWidth = calculateStageWidth(
            stage.value ?? 0,
            maxValue,
            maxWidth,
          );
          const numberText = stage.value.toLocaleString();
          const estimatedTextWidth =
            (isTopBubble ? `${headline} ${numberText} times` : numberText)
              .length * 19;
          const bubble = calculateBubbleDimensions(
            stageWidth,
            isTopBubble,
            textWidths[stage.id] ?? estimatedTextWidth,
          );
          const lines = stage.label.split("\n");
          const longestLine = Math.max(...lines.map((line) => line.length));
          const labelBelow =
            stage.labelPosition === "left"
              ? stage.x + bubble.x - 20 - longestLine * 17 < 24
              : stage.labelPosition === "right" &&
                stage.x + bubble.width / 2 + 20 + 110 > viewBoxWidth - 24;

          return (
            <g key={stage.id} transform={`translate(${stage.x},${stage.y})`}>
              {/* Dropouts don't have bubbles, just text */}
              {stage.isDropout ? (
                <>
                  {/* Dropout with inline label + number (like "left swipes") */}
                  {stage.dropoutSide === "left" && (
                    <text
                      x="0"
                      y="40"
                      fill={colors.textDropout}
                      fontSize="30"
                      textAnchor="middle"
                      opacity={colors.textDropoutOpacity}
                    >
                      {stage.label}{" "}
                      <tspan fontWeight="bold">
                        {(stage.value ?? 0).toLocaleString()}
                      </tspan>
                    </text>
                  )}

                  {/* Dropout with stacked number + label (like "no match") */}
                  {stage.dropoutSide === "right" && (
                    <>
                      <text
                        x="0"
                        y="40"
                        fill={colors.textDropout}
                        fontSize="30"
                        fontWeight="bold"
                        textAnchor="middle"
                        opacity={colors.textDropoutOpacity}
                      >
                        {(stage.value ?? 0).toLocaleString()}
                      </text>
                      <text
                        x="0"
                        y="70"
                        fill={colors.textDropout}
                        fontSize="30"
                        textAnchor="middle"
                        opacity={colors.textDropoutOpacity}
                      >
                        {stage.label}
                      </text>
                    </>
                  )}
                </>
              ) : (
                <>
                  {/* Regular stages have bubbles */}
                  <rect
                    x={bubble.x}
                    y="0"
                    width={bubble.width}
                    height="56"
                    rx="28"
                    ry="28"
                    fill={colors.bubbleFill}
                    filter={`url(#${shadowId})`}
                  />

                  {/* Label text - positioned based on labelPosition */}
                  {stage.labelPosition === "above" ? (
                    // Top bubble - "{headline} X times" inside the bubble
                    <text
                      data-bubble-text={stage.id}
                      x="0"
                      y="40"
                      fill={colors.textNumber}
                      fontSize="30"
                      textAnchor="middle"
                    >
                      {headline}{" "}
                      <tspan fontWeight="bold">
                        {(stage.value ?? 0).toLocaleString()}
                      </tspan>
                      <tspan> times</tspan>
                    </text>
                  ) : (
                    // Regular bubbles - just the number inside
                    <text
                      data-bubble-text={stage.id}
                      x="0"
                      y="40"
                      fill={colors.textNumber}
                      fontSize="30"
                      fontWeight="bold"
                      textAnchor="middle"
                    >
                      {numberText}
                    </text>
                  )}

                  {/* Side labels for non-top bubbles */}
                  {stage.labelPosition === "left" && !labelBelow && (
                    <text
                      x={bubble.x - 20}
                      y="40"
                      fill={colors.textLabel}
                      fontSize="30"
                      textAnchor="end"
                      opacity={colors.textLabelOpacity}
                    >
                      {lines.map((line, index) => (
                        <tspan
                          key={line}
                          x={bubble.x - 20}
                          y={40 + (index - (lines.length - 1) / 2) * 32}
                        >
                          {line}
                        </tspan>
                      ))}
                    </text>
                  )}

                  {stage.note && (
                    <text
                      x={labelBelow ? 0 : bubble.x - 20}
                      y={(labelBelow ? 124 : 74) + (lines.length - 1) * 16}
                      fill={colors.textLabel}
                      fontSize="22"
                      textAnchor={labelBelow ? "middle" : "end"}
                      opacity={colors.textLabelOpacity}
                    >
                      {stage.note}
                    </text>
                  )}

                  {stage.labelPosition === "right" && !labelBelow && (
                    <>
                      <text
                        x={bubble.x + bubble.width + 20}
                        y="40"
                        fill={colors.textLabel}
                        fontSize="30"
                        textAnchor="start"
                        opacity={colors.textLabelOpacity}
                      >
                        right
                      </text>
                      <text
                        x={bubble.x + bubble.width + 20}
                        y="70"
                        fill={colors.textLabel}
                        fontSize="30"
                        textAnchor="start"
                        opacity={colors.textLabelOpacity}
                      >
                        swipes
                      </text>
                    </>
                  )}

                  {(stage.labelPosition === "below" || labelBelow) && (
                    <text
                      x="0"
                      y="90"
                      fill={colors.textLabel}
                      fontSize="30"
                      textAnchor="middle"
                      opacity={colors.textLabelOpacity}
                    >
                      {stage.label}
                    </text>
                  )}
                </>
              )}
            </g>
          );
        })}

        {/* Footer text - only show in shareable variant */}
        {variant === "shareable" && (
          <text
            x="970"
            y={1970 + rowShift}
            fill={colors.textFooter}
            fontSize="14"
            textAnchor="end"
            opacity={colors.textFooterOpacity}
          >
            generated with swipestats.io
          </text>
        )}
      </svg>
    </div>
  );
}
