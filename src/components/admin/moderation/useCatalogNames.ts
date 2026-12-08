"use client";

import { useEffect, useMemo, useState } from "react";

import type { AdminListingDetail } from "@/lib/api/adminModeration";
import {
  getAllCities,
  getBodyTypes,
  getCategories,
  getFreeZones,
  getMakes,
  getModels,
  getTypes,
} from "@/lib/catalogData";

export interface CatalogNames {
  category: string | null;
  type: string | null;
  make: string | null;
  model: string | null;
  bodyType: string | null;
  city: string | null;
  freeZone: string | null;
}

const EMPTY: CatalogNames = {
  category: null,
  type: null,
  make: null,
  model: null,
  bodyType: null,
  city: null,
  freeZone: null,
};

/** Catalog lookup is best-effort: a failure only removes the friendly name. */
export function useCatalogNames(detail: AdminListingDetail | null): CatalogNames {
  const [names, setNames] = useState<CatalogNames>(EMPTY);

  const categoryId = detail?.categoryId ?? null;
  const typeId = detail?.typeId ?? null;
  const makeId = detail?.makeId ?? null;
  const modelId = detail?.modelId ?? null;
  const bodyTypeId = detail?.bodyTypeId ?? null;
  const cityId = detail?.cityId ?? null;
  const freeZoneId = detail?.freeZoneId ?? null;

  useEffect(() => {
    if (!detail) {
      setNames(EMPTY);
      return;
    }

    let active = true;

    const load = async () => {
      const [categories, makes, models, bodyTypes, types, cities, freeZones] =
        await Promise.all([
          categoryId ? getCategories().catch(() => []) : Promise.resolve([]),
          makeId ? getMakes().catch(() => []) : Promise.resolve([]),
          makeId ? getModels(makeId).catch(() => []) : Promise.resolve([]),
          categoryId ? getBodyTypes(categoryId).catch(() => []) : Promise.resolve([]),
          categoryId ? getTypes(categoryId).catch(() => []) : Promise.resolve([]),
          cityId ? getAllCities().catch(() => []) : Promise.resolve([]),
          freeZoneId ? getFreeZones().catch(() => []) : Promise.resolve([]),
        ]);

      if (!active) return;

      const find = (rows: { id: string; name: string }[], id: string | null) =>
        id === null ? null : (rows.find((row) => row.id === id)?.name ?? null);

      setNames({
        category: find(categories, categoryId),
        type: find(types, typeId),
        make: find(makes, makeId),
        model: find(models, modelId),
        bodyType: find(bodyTypes, bodyTypeId),
        city: find(cities, cityId),
        freeZone: find(freeZones, freeZoneId),
      });
    };

    void load();

    return () => {
      active = false;
    };
  }, [
    detail,
    categoryId,
    typeId,
    makeId,
    modelId,
    bodyTypeId,
    cityId,
    freeZoneId,
  ]);

  return useMemo(() => names, [names]);
}
