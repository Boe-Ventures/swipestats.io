"use client";

import { useEffect, useRef, useState } from "react";

import { fromDemoJson, type DemoData, type DemoJson } from "@/lib/demo-profile";

/**
 * Loads the demo profile from /demo-profile.json once the returned ref's
 * element is near the viewport.
 */
export function useDemoProfile() {
  const [demoData, setDemoData] = useState<DemoData | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Intersection Observer to detect when component is in viewport
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setIsVisible(true);
        }
      },
      {
        rootMargin: "200px", // Start loading 200px before it comes into view
      },
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => observer.disconnect();
  }, []);

  // Fetch demo data when component becomes visible
  useEffect(() => {
    if (!isVisible || demoData) return;

    fetch("/demo-profile.json")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load demo data");
        // Trust boundary: a first-party static asset written by
        // src/scripts/demo/export-demo-profile.ts from toDemoJson.
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion
        return (await res.json()) as DemoJson;
      })
      .then((data) => setDemoData(fromDemoJson(data)))
      .catch((error) => {
        console.error("Failed to load demo data:", error);
      });
  }, [isVisible, demoData]);

  return { demoData, containerRef };
}
