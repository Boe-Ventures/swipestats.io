"use client";

import { CtaCard } from "./CtaCard";
import { NewsletterCard } from "./NewsletterCard";
import { ProductCard } from "./ProductCard";
import { SponsorCard } from "./SponsorCard";
import {
  ACTIVE_SPONSOR_CAMPAIGN,
  isSponsorCampaignActive,
} from "@/lib/sponsorship";

/**
 * The in-article card before a top-level h2. The Velite build puts a
 * <CtaSlot index={n} /> before every h2 (n counts from 0); every 2nd one
 * gets a card, each with its own job: upload your data, the newsletter,
 * then one SwipeStats product each. The research sponsor sits last because
 * the sitewide bar already promotes it.
 */
export function CtaSlot({ index }: { index?: string }) {
  switch (Number(index)) {
    case 1:
      return <CtaCard />;
    case 3:
      return <NewsletterCard />;
    case 5:
      return <ProductCard product="profile-compare" />;
    case 7:
      return <ProductCard product="swiperank" />;
    case 9:
      return isSponsorCampaignActive(ACTIVE_SPONSOR_CAMPAIGN) ? (
        <SponsorCard />
      ) : null;
    default:
      return null;
  }
}

/** Stands in for CtaSlot on posts with enableAutoCtAs: false. */
export function NoCtaSlot() {
  return null;
}
