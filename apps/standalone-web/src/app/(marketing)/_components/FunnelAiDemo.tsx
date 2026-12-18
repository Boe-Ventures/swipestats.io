"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, LoaderCircle, RotateCcw, Sparkles } from "lucide-react";
import { withInternalUtm } from "@/lib/cta-links";
import { getFunnelColors } from "../insights/tinder/[tinderId]/_components/funnel-colors";
import {
  calculateBubbleDimensions,
  calculateStageWidth,
  createTransitionPath,
} from "../insights/tinder/[tinderId]/_components/funnel-path-utils";
import styles from "./FunnelAiDemo.module.css";

// Rounded median estimates from three local runs on the 1,265-thread demo. No message data goes to the client.
const chats = 560;
const swaps = 100;
const meetings = 80;

type Phase = "idle" | "loading" | "ready" | "replaying";
type DemoProps = {
  messages: number;
  theme: "light" | "dark";
};

export function FunnelAiDemo({ messages, theme }: DemoProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const loading = phase === "loading" || phase === "replaying";
  const ready = phase === "ready";
  const expanded = ready || phase === "replaying";
  const id = useId().replace(/:/g, "");
  const colors = getFunnelColors(theme);
  // The AI layers stay a faint rose so estimates never read as export data.
  const aiOpacity = theme === "dark" ? 0.32 : 0.2;
  const shadow = `shadow-${id}`;
  const fade = `fade-${id}`;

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

  // Continue from the bottom of the messages bubble, on the Insights chart's
  // 256-unit rhythm. Below the divider the streams are sized against messages,
  // not swipes, so the estimates are wide enough to read.
  const divider = 36;
  const scaleWidth = 160;
  const source = { x: 400, y: -56, value: messages };
  const conversations = {
    x: 350,
    y: 200,
    value: chats,
    label: "two-way chats",
  };
  const unanswered = {
    x: 640,
    y: 200,
    value: messages - chats,
    label: "no clear reply",
  };
  const contacts = { x: 395, y: 456, value: swaps, label: "swapped contacts" };
  const noSwap = {
    x: 650,
    y: 456,
    value: chats - swaps,
    label: "kept chatting",
  };
  const dates = { x: 500, y: 712, value: meetings, label: "met in person" };
  const outcomes = [conversations, unanswered, contacts, noSwap, dates];

  function ribbon(from: typeof source, to: typeof source) {
    const halfWidth = (value: number) =>
      Math.max(2, calculateStageWidth(value, messages, scaleWidth) / 2);
    const start = from === source ? divider : from.y + 56;
    const faded = to === unanswered;
    return (
      <path
        transform={`translate(${to.x} ${to.y})`}
        d={createTransitionPath(
          from.x,
          halfWidth(from.value),
          to.x,
          halfWidth(to.value),
          to.y - start,
        )}
        fill={faded ? `url(#${fade})` : "var(--primary)"}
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
        viewBox="0 0 1000 812"
        fontSize="30"
        textAnchor="middle"
      >
        <defs>
          <linearGradient id={fade} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="20%" stopColor="var(--primary)" stopOpacity={0.6} />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
          </linearGradient>
          <filter id={shadow} x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="3"
              floodColor={colors.bubbleShadowColor}
            />
          </filter>
        </defs>
        <line
          x1="24"
          x2="976"
          y1={divider}
          y2={divider}
          stroke="var(--primary)"
          strokeOpacity={0.35}
          strokeWidth="2"
          strokeDasharray="2 8"
          strokeLinecap="round"
        />
        <text
          x="24"
          y={divider + 34}
          textAnchor="start"
          fontSize="22"
          fill="var(--primary)"
          className={styles.tag}
        >
          AI estimates
        </text>
        {/* One layer, so overlapping streams don't darken each other. */}
        <g opacity={aiOpacity}>
          {ribbon(source, unanswered)}
          {ribbon(source, conversations)}
          {ribbon(conversations, noSwap)}
          {ribbon(conversations, contacts)}
          {ribbon(contacts, dates)}
          {ribbon(noSwap, dates)}
        </g>
        {outcomes.map((node) => {
          const { x, y, value, label } = node;
          const number = `≈${value.toLocaleString()}`;
          const bubble = calculateBubbleDimensions(
            calculateStageWidth(value, messages, scaleWidth),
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
              {node === unanswered ? (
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
                    stroke="var(--primary)"
                    strokeOpacity={0.3}
                    strokeWidth="1.5"
                  />
                  <text y="40" fontWeight="bold" fill={colors.textNumber}>
                    {number}
                  </text>
                  <text
                    x={
                      node === noSwap
                        ? bubble.x + bubble.width + 20
                        : bubble.x - 20
                    }
                    y="40"
                    textAnchor={node === noSwap ? "start" : "end"}
                    className={styles.label}
                    fill={colors.textLabel}
                    opacity={colors.textLabelOpacity}
                  >
                    {label}
                  </text>
                </>
              )}
            </g>
          );
        })}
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
            <>
              <Sparkles aria-hidden className="size-[18px]" />
              Go further with AI
              <span className="border-l border-white/30 pl-2.5 text-xs font-medium">
                Demo
              </span>
            </>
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
            Upload your data <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
      <span role="status" className="sr-only">
        {loading && "Analyzing demo messages"}
        {ready &&
          `Demo AI estimates. ${outcomes.map(({ label, value }) => `${label}: about ${value}.`).join(" ")}`}
      </span>
    </div>
  );
}
