"use client";

import React from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

type ElementWithChildren = { children?: React.ReactNode };

interface FAQItem {
  question: string;
  answerElements: React.ReactNode[];
}

/** Recursively extract plain text from React nodes (for JSON-LD) */
function getTextContent(node: React.ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (!node) return "";
  if (Array.isArray(node)) return node.map(getTextContent).join("");
  if (React.isValidElement<ElementWithChildren>(node)) {
    return getTextContent(node.props.children);
  }
  return "";
}

/** An MDX h3, either the intrinsic tag or a component named "h3". */
function isH3(element: React.ReactElement): boolean {
  const { type } = element;
  return (
    type === "h3" ||
    (typeof type === "function" &&
      "displayName" in type &&
      type.displayName === "h3")
  );
}

/** Group children by h3 boundaries into question/answer pairs */
function parseFAQItems(children: React.ReactNode): FAQItem[] {
  const items: FAQItem[] = [];
  let currentQuestion: string | null = null;
  let currentAnswerElements: React.ReactNode[] = [];

  React.Children.forEach(children, (child) => {
    if (React.isValidElement<ElementWithChildren>(child) && isH3(child)) {
      if (currentQuestion) {
        items.push({
          question: currentQuestion,
          answerElements: [...currentAnswerElements],
        });
      }
      currentQuestion = getTextContent(child.props.children);
      currentAnswerElements = [];
    } else if (currentQuestion) {
      currentAnswerElements.push(child);
    }
  });

  if (currentQuestion) {
    items.push({
      question: currentQuestion,
      answerElements: [...currentAnswerElements],
    });
  }

  return items;
}

export function FAQ({ children }: { children: React.ReactNode }) {
  const items = parseFAQItems(children);

  if (items.length === 0) return null;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answerElements.map(getTextContent).join("").trim(),
      },
    })),
  };

  return (
    <section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Accordion className="border-border w-full border-b">
        {items.map((item, index) => (
          <AccordionItem
            key={index}
            value={`faq-${index}`}
            className="border-border border-t border-b-0"
          >
            <AccordionTrigger className="hover:text-primary data-panel-open:text-primary cursor-pointer py-[18px] text-left text-lg leading-snug font-[650] tracking-[-0.01em] hover:no-underline">
              {item.question}
            </AccordionTrigger>
            <AccordionContent className="pb-[18px]">
              <div className="text-muted-foreground flex flex-col gap-3 [&_li]:text-[17px] [&_li]:leading-[1.65] [&_p]:text-[17px] [&_p]:leading-[1.65]">
                {item.answerElements}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
