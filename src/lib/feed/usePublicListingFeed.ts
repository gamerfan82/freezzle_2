"use client";

/**
 * React binding for `PublicListingFeed` and the catalog lookups the public feed
 * needs to render names from backend IDs.
 */
import { useEffect, useMemo, useRef, useState } from "react";

import { fetchListingPage, type PublicListingQuery } from "@/lib/api/listings";
import {
  getAllCities,
  getBodyTypes,
  getCategories,
  getFreeZones,
  getMakes,
  getModels,
} from "@/lib/catalogData";
import type { City, FreeZone } from "@/lib/api/locations";
import type {
  TaxonomyBodyType,
  TaxonomyCategory,
  TaxonomyMake,
  TaxonomyModel,
} from "@/lib/api/taxonomy";
import {
  PublicListingFeed,
  type ListingFeedSnapshot,
  EMPTY_FEED_SNAPSHOT,
} from "./listingFeed";

export interface UsePublicListingFeedResult extends ListingFeedSnapshot {
  loadMore: () => void;
  retry: () => void;
}

export function usePublicListingFeed(
  query: PublicListingQuery | null,
): UsePublicListingFeedResult {
  const feedRef = useRef<PublicListingFeed | null>(null);
  if (!feedRef.current) {
    feedRef.current = new PublicListingFeed({ fetchPage: fetchListingPage });
  }

  const [snapshot, setSnapshot] = useState<ListingFeedSnapshot>(EMPTY_FEED_SNAPSHOT);

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    return feed.subscribe(setSnapshot);
  }, []);

  // The feed compares serialized requests itself; the key keeps this effect from
  // firing on every render while still delivering the latest query object.
  const queryRef = useRef<PublicListingQuery | null>(query);
  queryRef.current = query;
  const queryKey = query ? JSON.stringify(query) : "";

  useEffect(() => {
    feedRef.current?.setQuery(queryRef.current);
  }, [queryKey]);

  const loadMore = useMemo(
    () => () => feedRef.current?.loadMore(),
    [],
  );
  const retry = useMemo(() => () => feedRef.current?.retry(), []);

  return { ...snapshot, loadMore, retry };
}

export interface FeedCatalog {
  ready: boolean;
  categories: TaxonomyCategory[];
  makes: TaxonomyMake[];
  modelsByMake: Record<string, TaxonomyModel[]>;
  bodyTypes: TaxonomyBodyType[];
  freeZones: FreeZone[];
  cities: City[];
}

const EMPTY_CATALOG: FeedCatalog = {
  ready: false,
  categories: [],
  makes: [],
  modelsByMake: {},
  bodyTypes: [],
  freeZones: [],
  cities: [],
};

async function safe<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch {
    // A failing catalog only costs display names; the feed itself must still load.
    return [];
  }
}

/**
 * Loads every public catalog the feed reads (categories, makes, models, body
 * types, free zones, cities) through the existing cached readers.
 */
export function useFeedCatalog(): FeedCatalog {
  const [catalog, setCatalog] = useState<FeedCatalog>(EMPTY_CATALOG);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [categories, makes, freeZones, cities] = await Promise.all([
        safe(getCategories),
        safe(getMakes),
        safe(getFreeZones),
        safe(getAllCities),
      ]);

      const approvedCategoryId = categories.find(
        (category) => category.slug === "passenger-car",
      )?.id;
      const bodyTypes = approvedCategoryId
        ? await safe(() => getBodyTypes(approvedCategoryId))
        : [];

      const modelLists = await Promise.all(makes.map((make) => safe(() => getModels(make.id))));
      const modelsByMake: Record<string, TaxonomyModel[]> = {};
      makes.forEach((make, index) => {
        modelsByMake[make.id] = modelLists[index] ?? [];
      });

      if (cancelled) return;
      setCatalog({
        ready: true,
        categories,
        makes,
        modelsByMake,
        bodyTypes,
        freeZones,
        cities,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return catalog;
}
