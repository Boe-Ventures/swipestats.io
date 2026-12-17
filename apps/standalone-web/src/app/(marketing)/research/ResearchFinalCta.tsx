"use client";

import { useState } from "react";
import { ArrowRight, Check, Copy, Download } from "lucide-react";

import { cn } from "@/components/ui/lib/utils";
import { marketingButton } from "../_components/marketing-ui";
import { SAMPLE_DOWNLOAD } from "./sample";

const FILE = "swipestats-demo-dataset.jsonl";

/** Each snippet reads the free sample as it ships: metadata, profile, citation. */
const snippets = {
  Python: [
    "import pandas as pd",
    `rows = pd.read_json("${FILE}", lines=True)`,
    `profiles = rows[rows.type == "profile"]`,
  ],
  R: [
    "library(jsonlite)",
    `rows <- stream_in(file("${FILE}"))`,
    `profiles <- rows[rows$type == "profile", ]`,
  ],
  Shell: [
    `unzip ${FILE}.zip`,
    `grep '"type":"profile"' ${FILE} | jq .profile.gender`,
  ],
} as const;

type Language = keyof typeof snippets;

const LANGUAGES: Language[] = ["Python", "R", "Shell"];

const checks = [
  "1 complete profile record",
  "70+ documented variables",
  "Metadata and citation lines included",
  "Same schema as every paid dataset",
];

function Terminal() {
  const [language, setLanguage] = useState<Language>("Python");
  const [copied, setCopied] = useState(false);
  const code = snippets[language].join("\n");

  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="ss-ink dark min-w-0 rounded-[20px] border border-white/10 p-2 shadow-xl">
      <div className="flex items-center justify-between gap-3 px-2 py-1.5">
        <div className="flex gap-1" role="tablist" aria-label="Language">
          {LANGUAGES.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={language === name}
              onClick={() => setLanguage(name)}
              className={cn(
                "ss-mono rounded-lg px-3 py-1.5 text-[12.5px] transition-colors",
                language === name
                  ? "bg-white/10 text-white"
                  : "text-white/50 hover:text-white",
              )}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={copy}
          className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12.5px] font-semibold text-gray-950 transition hover:bg-gray-100"
        >
          {copied ? (
            <Check className="size-3.5" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <div className="rounded-[14px] bg-black/40 p-5">
        <pre className="ss-mono m-0 overflow-x-auto text-[13px] leading-6 text-white">
          {snippets[language].map((line, i) => (
            <div key={line}>
              <span className="text-white/30 select-none">
                {language === "Shell" ? "$ " : `${i + 1}  `}
              </span>
              {line}
            </div>
          ))}
        </pre>
        <ul className="m-0 mt-4 flex list-none flex-col gap-2 border-t border-white/10 p-0 pt-4">
          {checks.map((check) => (
            <li
              key={check}
              className="ss-mono flex items-center gap-2.5 text-[12.5px] text-white/70"
            >
              <Check className="size-3.5 text-emerald-400" aria-hidden />
              {check}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ResearchFinalCta() {
  return (
    <section className="border-border border-t py-28 max-[720px]:py-16">
      <div className="ss-wrap grid items-center gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
        <div className="flex min-w-0 flex-col gap-6">
          <p className="ss-label ss-label-rose">Try it first</p>
          <h2 className="ss-display text-[clamp(40px,5vw,72px)]">
            Start with one record.
          </h2>
          <p className="ss-lede max-w-[480px]">
            Download the free sample, load it in a few lines, and check the
            fields fit your study before you buy.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href={SAMPLE_DOWNLOAD}
              download
              className={marketingButton({ variant: "primary", size: "lg" })}
            >
              <Download className="size-4" aria-hidden />
              Download free sample
            </a>
            <a
              href="mailto:kris@swipestats.io?subject=Research%20dataset%20inquiry"
              className={marketingButton({ variant: "ghost", size: "lg" })}
            >
              Discuss your study
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </div>
        </div>
        <Terminal />
      </div>
    </section>
  );
}
