"use client";

import { useQuery } from "@tanstack/react-query";

import { useDomain } from "@/domain/react";

import { ComparisonList } from "./ComparisonList";
import { ProfileCompareStart } from "./_components/profile-compare-start";

/** The Profile Compare page: the start when there are no comparisons yet. */
export function ProfileCompareHome() {
  const domain = useDomain();
  const comparisons = useQuery(domain.profileCompare.list.queryOptions());
  if (comparisons.data?.length === 0) return <ProfileCompareStart />;
  return <ComparisonList />;
}
