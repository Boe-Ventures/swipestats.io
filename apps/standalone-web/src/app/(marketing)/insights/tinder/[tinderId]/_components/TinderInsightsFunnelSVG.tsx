import { useId, useLayoutEffect, useRef, useState } from "react";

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
  approximate?: boolean; // Estimated values render with a leading "≈"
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
}

interface CustomData {
  dateAttended: number | null;
  sleptWithEventually: number | null;
  relationshipsStarted: number | null;
}

interface TinderInsightsFunnelSVGProps {
  globalMeta: GlobalMeta;
  customData: CustomData | undefined;
  hasCustomData: boolean;
  variant: FunnelVariant;
  theme: "light" | "dark";
}

export function TinderInsightsFunnelSVG({
  globalMeta,
  customData,
  hasCustomData,
  variant,
  theme,
}: TinderInsightsFunnelSVGProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [textWidths, setTextWidths] = useState<Record<string, number>>({});
  const instanceId = useId().replace(/:/g, "");
  const backgroundId = `funnel-background-${instanceId}`;
  const dropoutId = `funnel-dropout-${instanceId}`;
  const shadowId = `funnel-shadow-${instanceId}`;
  // Get theme-appropriate colors with variant
  const colors = getFunnelColors(theme, variant);

  // SVG coordinate system
  const viewBoxWidth = 1000;
  const centerX = viewBoxWidth / 2;
  const stageSpacing = 256; // Vertical spacing between stages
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
  // Rows below "messaged records" shift down one step when the estimate exists.
  const rowShift = hasRealConversations ? stageSpacing : 0;
  const maxValue = combinedSwipesTotal || 1; // Avoid division by zero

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
    hasCustomData,
    customData?.dateAttended,
    customData?.sleptWithEventually,
    customData?.relationshipsStarted,
  ]);

  // Calculate viewBox dimensions based on content
  // For shareable variant: include space for title (225) and footer (1970)
  // For neutral variant: tighter bounds around actual content
  const getViewBoxParams = () => {
    if (variant === "shareable") {
      return { startY: 0, height: 2000 + rowShift };
    }
    // For neutral variant, crop top and bottom whitespace
    const startY = 220; // Start just above first bubble at Y=300
    // The estimate row carries a two-line caption, so it needs extra room
    // when it is the last row.
    if (hasCustomData) {
      // Last row at Y=1580, plus bubble (56) + label (40) + padding (80)
      return { startY, height: 1756 + rowShift - startY };
    }
    // Without custom data, last row at Y=1068 (or the estimate row below it)
    return {
      startY,
      height: (hasRealConversations ? 1324 + 210 : 1244) - startY,
    };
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

  // Row 0 (Y=300): Total Swipes (just the title bubble)
  const totalSwipesX = centerX;
  const totalSwipesY = 300;
  stages.push({
    id: "total-swipes",
    value: combinedSwipesTotal,
    label: "You swiped",
    labelPosition: "above",
    x: totalSwipesX,
    y: totalSwipesY,
    showPath: false,
  });

  // Row 1 (Y=556): Left Swipes (dropout) and Right Swipes
  const leftSwipesX = 300;
  const rightSwipesX = 700;
  const row1Y = 556;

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
  // Row 2 (Y=812): match records and right swipes without a match record
  const matchesX = 550;
  const noMatchRecordX = 800;
  const row2Y = 812;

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
      label: "no match record",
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

  // Row 3 (Y=1068): message records and matches without a message record
  const chatsX = 400;
  const noMessageRecordX = 620;
  const row3Y = 1068;

  stages.push({
    id: "chats",
    value: globalMeta.conversationsWithMessages ?? 0,
    label: "messaged records",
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
      label: "no message record",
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

  // Row 4 (Y=1324): AI-estimated two-way conversations. Exports contain only
  // the uploader's messages, so this is inferred, never observed, and is
  // labelled as an estimate wherever it appears.
  const realConversationsX = 320;
  const realConversationsWidth = calculateStageWidth(
    realConversations ?? 0,
    maxValue,
    maxWidth,
  );
  if (hasRealConversations) {
    const row4Y = 1324;
    stages.push({
      id: "real-conversations",
      value: realConversations,
      label: "real conversations",
      labelPosition: "left",
      x: realConversationsX,
      y: row4Y,
      showPath: true,
      prevStageX: chatsX,
      prevStageHalfWidth: chatsWidth / 2,
      approximate: true,
      note: "AI estimate from your messages",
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
        approximate: true,
      });
    }
  }

  // Self-reported outcome counts can overlap (for example, a relationship can
  // also be a sexual encounter), so they are displayed without residuals.
  // Next row: reported dates - only if custom data exists
  if (hasCustomData && customData) {
    const datesWidth = calculateStageWidth(
      customData.dateAttended ?? 0,
      maxValue,
      maxWidth,
    );
    const datesX = 300;
    const datesY = 1324 + rowShift;

    stages.push({
      id: "dates",
      value: customData.dateAttended ?? 0,
      label: "dates",
      labelPosition: "left",
      x: datesX,
      y: datesY,
      showPath: true,
      prevStageX: hasRealConversations ? realConversationsX : chatsX,
      prevStageHalfWidth: hasRealConversations
        ? realConversationsWidth / 2
        : chatsWidth / 2,
    });

    // Row 5 (Y=1580): independently reported outcomes
    const relationshipsValue = customData.relationshipsStarted ?? 0;
    const sexualEncountersValue = customData.sleptWithEventually ?? 0;
    const relationshipsX = 200;
    const sexualEncountersX = 450;
    const row5Y = 1580 + rowShift;

    stages.push({
      id: "relationships",
      value: relationshipsValue,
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
      value: sexualEncountersValue,
      label: "sexual encounters",
      labelPosition: "below",
      x: sexualEncountersX,
      y: row5Y,
      showPath: true,
      prevStageX: datesX,
      prevStageHalfWidth: datesWidth / 2,
    });
  }

  return (
    <div className="relative w-full overflow-hidden rounded-lg">
      <svg
        ref={svgRef}
        viewBox={`0 ${viewBoxStartY} ${viewBoxWidth} ${viewBoxHeight}`}
        className="h-auto w-full"
        role="img"
        aria-label="Observed Tinder activity and reported outcomes"
        style={{ maxHeight: "1200px", fontVariantNumeric: "tabular-nums" }}
      >
        <desc>
          A funnel visualization of exported Tinder activity from{" "}
          {combinedSwipesTotal.toLocaleString()} total swipes through match and
          message records. Off-path totals show aggregate records absent from
          the next exported stage.
          {hasRealConversations
            ? ` About ${realConversations.toLocaleString()} messaged matches look like two-way conversations. This is an AI estimate from your own messages, because exports do not include replies.`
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
          const numberText = `${stage.approximate ? "≈" : ""}${stage.value.toLocaleString()}`;
          const estimatedTextWidth =
            (isTopBubble ? `You swiped ${numberText} times` : numberText)
              .length * 19;
          const bubble = calculateBubbleDimensions(
            stageWidth,
            isTopBubble,
            textWidths[stage.id] ?? estimatedTextWidth,
          );
          const labelBelow =
            stage.labelPosition === "left"
              ? stage.x + bubble.x - 20 - stage.label.length * 17 < 24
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
                        {stage.approximate ? "≈" : ""}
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
                    // Top bubble - "You swiped X times" inside the bubble
                    <text
                      data-bubble-text={stage.id}
                      x="0"
                      y="40"
                      fill={colors.textNumber}
                      fontSize="30"
                      textAnchor="middle"
                    >
                      You swiped{" "}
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
                      {stage.label}
                    </text>
                  )}

                  {stage.note && (
                    <text
                      x={labelBelow ? 0 : bubble.x - 20}
                      y={labelBelow ? 124 : 74}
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
