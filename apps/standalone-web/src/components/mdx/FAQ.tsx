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
    <section className="not-prose my-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Accordion className="w-full">
        {items.map((item, index) => (
          <AccordionItem
            key={index}
            value={`faq-${index}`}
            className="dark:border-border border-b border-gray-200"
          >
            <AccordionTrigger className="dark:text-foreground cursor-pointer py-5 text-left text-base leading-7 font-semibold text-gray-900 transition-colors hover:text-rose-600 hover:no-underline data-panel-open:text-rose-600 lg:text-lg dark:hover:text-rose-400 dark:data-panel-open:text-rose-400">
              {item.question}
            </AccordionTrigger>
            <AccordionContent className="pb-5">
              <div className="prose prose-gray dark:text-muted-foreground max-w-none text-base leading-7 text-gray-600 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                {item.answerElements}
              </div>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
