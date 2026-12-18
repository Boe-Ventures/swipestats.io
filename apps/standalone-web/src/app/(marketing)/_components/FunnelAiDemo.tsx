"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, RotateCcw } from "lucide-react";
import { withInternalUtm } from "@/lib/cta-links";
import { getFunnelColors } from "../insights/tinder/[tinderId]/_components/funnel-colors";
import {
  calculateBubbleDimensions,
  calculateStageWidth,
  createTransitionPath,
} from "../insights/tinder/[tinderId]/_components/funnel-path-utils";
import styles from "./FunnelAiDemo.module.css";

// Rounded estimates from local AI passes over the demo profile's 1,265
// threads. Each real chat either went somewhere (a plan, or a move to
// another app) or faded out. No message data goes to the client.
const chats = 560;
const furthered = 260;

type Phase = "idle" | "loading" | "ready" | "replaying";
type DemoProps = {
  messages: number;
  swipes: number;
  theme: "light" | "dark";
};

export function FunnelAiDemo({ messages, swipes, theme }: DemoProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const loading = phase === "loading" || phase === "replaying";
  const ready = phase === "ready";
  const expanded = ready || phase === "replaying";
  const id = useId().replace(/:/g, "");
  const colors = getFunnelColors(theme);
  const shadow = `shadow-${id}`;

  useEffect(() => {
    if (!loading) return;
    const timer = window.setTimeout(() => setPhase("ready"), 1200);
    return () => window.clearTimeout(timer);
  }, [loading]);

  useEffect(() => {
    if (!ready || !panel.current) return;
    // Leave the page alone if the visitor scrolled away during the demo.
    const bounds = panel.current.getBoundingClientRect();
    if (bounds.top < 0 || bounds.top >= window.innerHeight) return;
    panel.current.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [ready]);

  function play() {
    if (loading) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase(ready ? "idle" : "ready");
      return;
    }
    setPhase(ready ? "replaying" : "loading");
  }

  // Continue from the bottom of the messages bubble on the Insights chart's
  // scale and 256-unit rhythm, so the flow reads as one chart. A small floor
  // keeps the thinnest streams visible on phones.
  const source = { x: 400, y: -56, value: messages };
  const conversations = { x: 350, y: 200, value: chats, label: "real chats" };
  const unanswered = {
    x: 640,
    y: 200,
    value: messages - chats,
    label: "no clear reply",
  };
  // Where each real chat ended. A plan and a move to another app are the
  // same result from the export's side: the chat went somewhere it can't see.
  const further = {
    x: 340,
    y: 456,
    value: furthered,
    label: "made plans\nor left the app",
  };
  const faded = {
    x: 800,
    y: 456,
    value: chats - furthered,
    label: "faded out",
  };
  const dropouts = [unanswered, faded];
  const outcomes = [conversations, unanswered, further, faded];

  function ribbon(from: typeof source, to: typeof source) {
    // A flat floor would draw every estimate at the same width. A small base
    // plus the true share keeps them visible and in the right order.
    const halfWidth = (value: number) =>
      value === messages
        ? calculateStageWidth(value, swipes, 320) / 2
        : 1.25 + calculateStageWidth(value, swipes, 320) / 2;
    const start = from.y + 56;
    // Widths are measured across, so a stream that leans looks thinner than
    // its number. Widen the end by the curve's steepest lean (vertical
    // tangents make that 1.5x the average) so every stream reads true.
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
        // Dead ends stay solid but lighter, so their width still reads.
        opacity={fades ? 0.45 : undefined}
      />
    );
  }

  return (
    <div
      ref={panel}
      className={styles.demo}
      data-phase={phase}
      data-expanded={expanded}
    >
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
        {/* One layer, so overlapping streams don't darken each other. */}
        <g opacity={colors.pathMainOpacity}>
          {ribbon(source, conversations)}
          {ribbon(conversations, further)}
        </g>
        {outcomes.map((node) => {
          const { x, y, value, label } = node;
          const number = value.toLocaleString();
          const bubble = calculateBubbleDimensions(
            calculateStageWidth(value, swipes, 320),
            false,
            number.length * 19,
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
                    {/* Long labels wrap, like "right swipes" up top. */}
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
        {/* What happened next is the visitor's to add, so the chart only
            hints at it: a dotted line to an empty stage. */}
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
            y="160"
            textAnchor="start"
            className={styles.label}
            fill={colors.textLabel}
            opacity={colors.textLabelOpacity}
          >
            what happened next?
          </text>
        </g>
      </svg>
      <div className="flex min-h-11 items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={play}
          aria-disabled={loading}
          className={styles.trigger}
        >
          {ready ? (
            <>
              <RotateCcw aria-hidden className="size-3.5" />
              <span className="motion-reduce:hidden">Replay demo</span>
              <span className="motion-safe:hidden">Reset demo</span>
            </>
          ) : loading ? (
            <>
              <LoaderCircle
                aria-hidden
                className="size-4 motion-safe:animate-spin"
              />
              {expanded ? "Replaying…" : "Analyzing messages…"}
            </>
          ) : (
            "Go further with AI"
          )}
        </button>
        {expanded && (
          <Link
            href={withInternalUtm("/upload", {
              medium: "homepage_funnel",
              campaign: "upload_data",
              content: "ai_conversation_estimates",
            })}
            className="ss-link inline-flex min-h-11 items-center gap-1 text-[13px] sm:text-sm"
          >
            Add yours in the app <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <span role="status" className="sr-only">
        {loading && "Analyzing demo messages"}
        {ready &&
          `Demo AI estimates. ${outcomes.map(({ label, value }) => `${label.replace("\n", " ")}: about ${value}.`).join(" ")}`}
      </span>
    </div>
  );
}
