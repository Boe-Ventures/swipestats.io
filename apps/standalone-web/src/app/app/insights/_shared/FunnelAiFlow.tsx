"use client";

import { useId } from "react";
import { LoaderCircle } from "lucide-react";

import { getFunnelColors } from "@/app/app/insights/tinder/[tinderId]/_components/funnel-colors";
import {
  calculateBubbleDimensions,
  calculateStageWidth,
  createTransitionPath,
} from "@/app/app/insights/tinder/[tinderId]/_components/funnel-path-utils";
import styles from "./FunnelAiFlow.module.css";

export type FunnelAiPhase = "idle" | "loading" | "ready";

/**
 * The stages below "messages" in the swipe funnel: real chats, where they
 * went, and an empty "what happened next?" step. Drawn on the Insights
 * chart's scale so it continues the Sankey above it. Until it is ready, the
 * stages are a blurred hint behind a "Go further with AI" button.
 *
 * `chats` and `furthered` are null when no estimate exists yet; the hint
 * then shows question marks and nominal widths.
 */
export function FunnelAiFlow({
  messages,
  swipes,
  theme,
  chats,
  furthered,
  phase,
  onPlay,
  loadingLabel = "Analyzing messages…",
}: {
  messages: number;
  swipes: number;
  theme: "light" | "dark";
  chats: number | null;
  furthered: number | null;
  phase: FunnelAiPhase;
  onPlay: () => void;
  loadingLabel?: string;
}) {
  const id = useId().replace(/:/g, "");
  const colors = getFunnelColors(theme);
  const shadow = `shadow-${id}`;
  const loading = phase === "loading";
  const ready = phase === "ready";
  const known = chats !== null;
  // Shape only, for the blurred hint before an estimate exists.
  const chatValue = chats ?? Math.round(messages * 0.45);
  const furtherValue = furthered ?? Math.round(chatValue * 0.45);

  // Continue from the bottom of the messages bubble on the Insights chart's
  // scale and 256-unit rhythm, so the flow reads as one chart.
  const source = { x: 400, y: -56, value: messages };
  const conversations = {
    x: 350,
    y: 200,
    value: chatValue,
    label: "real chats",
  };
  const unanswered = {
    x: 640,
    y: 200,
    value: messages - chatValue,
    label: "no clear reply",
  };
  const further = {
    x: 340,
    y: 456,
    value: furtherValue,
    label: "made plans\nor left the app",
  };
  const faded = {
    x: 800,
    y: 456,
    value: chatValue - furtherValue,
    label: "faded out",
  };
  const dropouts = [unanswered, faded];
  const outcomes = [conversations, unanswered, further, faded];

  function ribbon(from: typeof source, to: typeof source) {
    // A small base plus the true share keeps thin estimates visible.
    const halfWidth = (value: number) =>
      value === messages
        ? calculateStageWidth(value, swipes, 320) / 2
        : 1.25 + calculateStageWidth(value, swipes, 320) / 2;
    const start = from.y + 56;
    // Widen the end by the curve's steepest lean so a leaning stream reads
    // as wide as its number.
    const lean = (1.5 * Math.abs(to.x - from.x)) / (to.y - start);
    const tilt = Math.sqrt(1 + lean * lean);
    const fades = to === unanswered || to === faded;
    return (
      <path
        transform={`translate(${to.x} ${to.y})`}
        d={createTransitionPath(
          from.x,
          halfWidth(from.value),
          to.x,
          halfWidth(to.value) * tilt,
          to.y - start,
        )}
        fill={colors.pathMain}
        opacity={fades ? 0.45 : undefined}
      />
    );
  }

  return (
    <div className={styles.demo} data-phase={phase} data-expanded={ready}>
      <svg
        aria-hidden
        className={styles.flow}
        viewBox="0 0 1000 740"
        fontSize="30"
        textAnchor="middle"
      >
        <defs>
          <filter id={shadow} x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="3"
              floodColor={colors.bubbleShadowColor}
            />
          </filter>
        </defs>
        {ribbon(source, unanswered)}
        {ribbon(conversations, faded)}
        <g opacity={colors.pathMainOpacity}>
          {ribbon(source, conversations)}
          {ribbon(conversations, further)}
        </g>
        {outcomes.map((node) => {
          const { x, y, value, label } = node;
          const number = known ? value.toLocaleString() : "?";
          const bubble = calculateBubbleDimensions(
            calculateStageWidth(value, swipes, 320),
            false,
            Math.max(number.length, 3) * 19,
          );
          return (
            <g
              key={label}
              transform={`translate(${x} ${y})`}
              className={styles.outcome}
              style={{ animationDelay: `${(y - 40) * 1.6}ms` }}
            >
              {dropouts.includes(node) ? (
                <g
                  fill={colors.textDropout}
                  opacity={colors.textDropoutOpacity}
                >
                  <text y="40" fontWeight="bold">
                    {number}
                  </text>
                  <text y="70" className={styles.label}>
                    {label}
                  </text>
                </g>
              ) : (
                <>
                  <rect
                    x={bubble.x}
                    width={bubble.width}
                    height="56"
                    rx="28"
                    fill={colors.bubbleFill}
                    filter={`url(#${shadow})`}
                  />
                  <text y="40" fontWeight="bold" fill={colors.textNumber}>
                    {number}
                  </text>
                  <text
                    x={bubble.x - 20}
                    y="40"
                    textAnchor="end"
                    className={styles.label}
                    fill={colors.textLabel}
                    opacity={colors.textLabelOpacity}
                  >
                    {label.split("\n").map((line, i, lines) => (
                      <tspan
                        key={line}
                        x={bubble.x - 20}
                        dy={i === 0 ? (1 - lines.length) * 16 : 32}
                      >
                        {line}
                      </tspan>
                    ))}
                  </text>
                </>
              )}
            </g>
          );
        })}
        {/* What happened next is the user's to add: a dotted line to an
            empty stage. */}
        <g
          transform={`translate(${further.x} ${further.y + 56})`}
          className={styles.outcome}
          style={{ animationDelay: `${(further.y + 140) * 1.6}ms` }}
        >
          <line
            y2="112"
            stroke={colors.pathMain}
            strokeWidth="4"
            strokeDasharray="2 10"
            strokeLinecap="round"
            opacity={colors.pathMainOpacity}
          />
          <rect
            x="-40"
            y="120"
            width="80"
            height="56"
            rx="28"
            fill="none"
            stroke={colors.textDropout}
            strokeOpacity="0.5"
            strokeWidth="2"
            strokeDasharray="6 6"
          />
          <text
            y="160"
            fontWeight="bold"
            fill={colors.textDropout}
            opacity={colors.textDropoutOpacity}
          >
            ?
          </text>
          <text
            x="60"
            textAnchor="start"
            className={styles.label}
            fill={colors.textLabel}
            opacity={colors.textLabelOpacity}
          >
            <tspan y="144">what happened next?</tspan>
            <tspan x="60" y="178" fontSize="24" opacity="0.75">
              Add your numbers in the app.
            </tspan>
          </text>
        </g>
      </svg>
      {!ready && (
        <div className="flex min-h-11 items-center px-4 sm:px-6">
          <button
            type="button"
            onClick={() => !loading && onPlay()}
            aria-disabled={loading}
            className={styles.trigger}
          >
            {loading ? (
              <>
                <LoaderCircle
                  aria-hidden
                  className="size-4 motion-safe:animate-spin"
                />
                {loadingLabel}
              </>
            ) : (
              "Go further with AI"
            )}
          </button>
        </div>
      )}
      <span role="status" className="sr-only">
        {loading && loadingLabel}
        {ready &&
          known &&
          `AI estimates. ${outcomes.map(({ label, value }) => `${label.replace("\n", " ")}: about ${value}.`).join(" ")}`}
      </span>
    </div>
  );
}
