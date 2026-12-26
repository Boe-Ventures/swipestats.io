import React from "react";
import { FaqList } from "@/app/(marketing)/_components/FaqList";
import { mdxElements, textOf } from "./elements";

type ElementWithChildren = { children?: React.ReactNode };

interface FAQItem {
  question: string;
  answerElements: React.ReactNode[];
}

/** Group children by h3 boundaries into question/answer pairs */
function parseFAQItems(children: React.ReactNode): FAQItem[] {
  const items: FAQItem[] = [];
  let currentQuestion: string | null = null;
  let currentAnswerElements: React.ReactNode[] = [];

  React.Children.forEach(children, (child) => {
    if (
      React.isValidElement<ElementWithChildren>(child) &&
      child.type === mdxElements.h3
    ) {
      if (currentQuestion) {
        items.push({
          question: currentQuestion,
          answerElements: [...currentAnswerElements],
        });
      }
      currentQuestion = textOf(child.props.children);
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
        text: item.answerElements.map(textOf).join("").trim(),
      },
    })),
  };

  return (
    <section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FaqList
        items={items.map((item) => ({
          q: item.question,
          a: (
            <div className="flex flex-col gap-3 [&_li]:text-[15px] [&_li]:leading-[1.7] [&_p]:text-[15px] [&_p]:leading-[1.7]">
              {item.answerElements}
            </div>
          ),
        }))}
      />
    </section>
  );
}
