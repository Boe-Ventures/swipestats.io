"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

import {
  FunnelAiFlow,
  type FunnelAiPhase,
} from "@/app/app/insights/_shared/FunnelAiFlow";
import { useTinderProfile } from "@/app/app/insights/tinder/[tinderId]/TinderProfileProvider";
import { useTheme } from "@/components/ui/theme";

// Rounded estimates from local AI passes over the demo profile's 1,265
// threads. Each real chat either went somewhere (a plan, or a move to
// another app) or faded out. No message data goes to the client.
const chats = 560;
const furthered = 260;

/**
 * Continues the demo window's swipe funnel: a short fake run that reveals
 * demo numbers.
 */
export function FunnelAiDemo({ onReady }: { onReady: () => void }) {
  const { meta } = useTinderProfile();
  const { resolvedTheme } = useTheme();
  const panel = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<FunnelAiPhase>("idle");

  function reveal() {
    setPhase("ready");
    onReady();
  }

  const finish = useEffectEvent(reveal);
  useEffect(() => {
    if (phase !== "loading") return;
    const timer = window.setTimeout(finish, 1200);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "ready" || !panel.current) return;
    // Leave the page alone if the visitor scrolled away during the demo.
    const bounds = panel.current.getBoundingClientRect();
    if (bounds.top < 0 || bounds.top >= window.innerHeight) return;
    panel.current.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [phase]);

  function play() {
    if (phase !== "idle") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) reveal();
    else setPhase("loading");
  }

  if (!meta) return null;

  return (
    <div ref={panel} className="@container">
      <FunnelAiFlow
        messages={meta.conversationsWithMessages}
        swipes={meta.swipeLikesTotal + meta.swipePassesTotal}
        theme={resolvedTheme}
        chats={chats}
        furthered={furthered}
        phase={phase}
        onPlay={play}
      />
    </div>
  );
}
