"use client";

import * as runtime from "react/jsx-runtime";

// Import all the custom components that might be used in MDX
import { CalloutBox } from "./CalloutBox";
import { CTA } from "./CTA";
import { CtaCard } from "./CtaCard";
import { CtaSlot, NoCtaSlot } from "./CtaSlot";
import { FeatureGrid } from "./FeatureGrid";
import { NewsletterCard } from "./NewsletterCard";
import { Quote } from "./Quote";
import { Stats } from "./Stats";
import { TLDR } from "./TLDR";
import { Video } from "./Video";
import { AffiliateDisclosure } from "./AffiliateDisclosure";
import { FAQ } from "./FAQ";
import { ImageGrid } from "./ImageGrid";
import { ProductCard } from "./ProductCard";
import { SponsorCard } from "./SponsorCard";
import { mdxElements } from "./elements";

const sharedComponents = {
  ...mdxElements,
  AffiliateDisclosure,
  FAQ,
  ImageGrid,
  CalloutBox,
  CTA,
  CtaCard,
  FeatureGrid,
  NewsletterCard,
  ProductCard,
  SponsorCard,
  Quote,
  Stats,
  TLDR,
  Video,
};

// Parse the Velite generated MDX code into a React component function
const useMDXComponent = (code: string) => {
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(code);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call
  return fn({ ...runtime }).default;
};

interface MDXProps {
  code: string;
  components?: Record<string, React.ComponentType>;
  /** Show the in-article cards the build placed before every 2nd h2. */
  autoCtas?: boolean;
}

// MDXContent component
export function MDXContent({ code, components, autoCtas = false }: MDXProps) {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const Component = useMDXComponent(code);
  return (
    <Component
      components={{
        ...sharedComponents,
        CtaSlot: autoCtas ? CtaSlot : NoCtaSlot,
        ...components,
      }}
    />
  );
}
