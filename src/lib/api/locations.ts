/**
 * Typed readers for the public location catalog (P4-05.2).
 *
 * Mirrors `apps/api/src/marketplace/http/dto/location-response.dto.ts`. Cities
 * are scoped by the province UUID; the client never invents a location and
 * never derives a UUID from a slug or a display name.
 *
 * Public requests (`auth: false`) carry no token. Failures reject and are never
 * flattened into an empty list.
 */
import { apiRequest } from "./client";
import { CatalogResponseError } from "./catalogErrors";

export interface Province {
  id: string;
  slug: string;
  name: string;
}

export interface City {
  id: string;
  provinceId: string;
  slug: string;
  name: string;
}

/** Mirrors `LocationFreeZoneDto`: the only three public free-zone fields. */
export interface FreeZone {
  id: string;
  slug: string;
  name: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isProvince(value: unknown): value is Province {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string"
  );
}

function isCity(value: unknown): value is City {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.provinceId === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string"
  );
}

async function readItems<T>(
  path: string,
  guard: (value: unknown) => value is T,
): Promise<T[]> {
  const body = await apiRequest<unknown>(path, { auth: false });
  const items = isRecord(body) ? body.items : undefined;

  if (!Array.isArray(items)) {
    throw new CatalogResponseError(path, "`items` is not an array");
  }

  return items.map((item, index) => {
    if (!guard(item)) {
      throw new CatalogResponseError(path, `item ${index} has an unexpected shape`);
    }
    return item;
  });
}

export function fetchProvinces(): Promise<Province[]> {
  return readItems("/locations/provinces", isProvince);
}

export function fetchCities(provinceId?: string): Promise<City[]> {
  const path = provinceId
    ? `/locations/cities?provinceId=${encodeURIComponent(provinceId)}`
    : "/locations/cities";
  return readItems(path, isCity);
}

function isFreeZone(value: unknown): value is FreeZone {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.slug === "string" &&
    typeof value.name === "string"
  );
}

export function fetchFreeZones(): Promise<FreeZone[]> {
  return readItems("/locations/free-zones", isFreeZone);
}
