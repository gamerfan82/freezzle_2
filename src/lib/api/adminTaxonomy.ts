/**
 * Typed client for the ADMIN taxonomy and location catalog (P4-ADMIN-02).
 *
 * Mirrors `apps/api/src/marketplace/http/dto/admin-taxonomy.dto.ts` and
 * `admin-location.dto.ts`. The admin list routes include retired (inactive)
 * rows — the public pickers hide them — so the panel can show and reactivate a
 * catalog entry instead of silently losing it.
 *
 * Every request carries the backend session token through `apiRequest`, and a
 * 401 triggers the shared single-flight refresh. Failures keep the backend
 * status and machine-readable code via `ApiError`; a payload with an unexpected
 * shape is rejected before the UI can render it.
 */
import { apiRequest } from "./client";

export type AttributeDataType = "STRING" | "NUMBER" | "BOOLEAN" | "ENUM";

export interface AdminCategory {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AdminType extends AdminCategory {
  categoryId: string;
}

export interface AdminMake {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
}

export interface AdminModel {
  id: string;
  makeId: string;
  categoryId: string | null;
  slug: string;
  name: string;
  isActive: boolean;
}

export interface AdminBodyType {
  id: string;
  categoryId: string | null;
  slug: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AdminAttributeOption {
  id: string;
  attributeId: string;
  value: string;
  label: string;
  sortOrder: number;
}

export interface AdminAttribute {
  id: string;
  key: string;
  label: string;
  dataType: AttributeDataType;
  unit: string | null;
  categoryId: string | null;
  isFilterable: boolean;
  sortOrder: number;
  isActive: boolean;
  options: AdminAttributeOption[];
}

export interface AdminProvince {
  id: string;
  slug: string;
  name: string;
}

export interface AdminCity {
  id: string;
  provinceId: string;
  slug: string;
  name: string;
  isActive: boolean;
}

export interface AdminFreeZone {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
}

export class AdminCatalogResponseError extends Error {
  readonly path: string;
  readonly reason: string;

  constructor(path: string, reason: string) {
    super(`Unexpected admin catalog response from ${path}: ${reason}`);
    this.name = "AdminCatalogResponseError";
    this.path = path;
    this.reason = reason;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

const DATA_TYPES = new Set<AttributeDataType>(["STRING", "NUMBER", "BOOLEAN", "ENUM"]);

function isSortedLabel(value: Record<string, unknown>): boolean {
  return (
    isString(value.id) &&
    isString(value.slug) &&
    isString(value.name) &&
    typeof value.sortOrder === "number" &&
    typeof value.isActive === "boolean"
  );
}

function isCategory(value: unknown): value is AdminCategory {
  return isRecord(value) && isSortedLabel(value);
}

function isType(value: unknown): value is AdminType {
  return isRecord(value) && isSortedLabel(value) && isString(value.categoryId);
}

function isMake(value: unknown): value is AdminMake {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.slug) &&
    isString(value.name) &&
    typeof value.isActive === "boolean"
  );
}

function isModel(value: unknown): value is AdminModel {
  return (
    isRecord(value) &&
    isMake(value) &&
    isString(value.makeId) &&
    (value.categoryId === null || isString(value.categoryId))
  );
}

function isBodyType(value: unknown): value is AdminBodyType {
  return (
    isRecord(value) &&
    isSortedLabel(value) &&
    (value.categoryId === null || isString(value.categoryId))
  );
}

function isAttributeOption(value: unknown): value is AdminAttributeOption {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.attributeId) &&
    isString(value.value) &&
    isString(value.label) &&
    typeof value.sortOrder === "number"
  );
}

function isAttribute(value: unknown): value is AdminAttribute {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.key) &&
    isString(value.label) &&
    isString(value.dataType) &&
    DATA_TYPES.has(value.dataType as AttributeDataType) &&
    (value.unit === null || isString(value.unit)) &&
    (value.categoryId === null || isString(value.categoryId)) &&
    typeof value.isFilterable === "boolean" &&
    typeof value.sortOrder === "number" &&
    typeof value.isActive === "boolean" &&
    Array.isArray(value.options) &&
    value.options.every(isAttributeOption)
  );
}

function isProvince(value: unknown): value is AdminProvince {
  return (
    isRecord(value) && isString(value.id) && isString(value.slug) && isString(value.name)
  );
}

function isCity(value: unknown): value is AdminCity {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.provinceId) &&
    isString(value.slug) &&
    isString(value.name) &&
    typeof value.isActive === "boolean"
  );
}

function isFreeZone(value: unknown): value is AdminFreeZone {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.slug) &&
    isString(value.name) &&
    typeof value.isActive === "boolean"
  );
}

async function readItems<T>(
  path: string,
  guard: (value: unknown) => value is T,
): Promise<T[]> {
  const body = await apiRequest<unknown>(path, { auth: true });
  const items = isRecord(body) ? body.items : undefined;

  if (!Array.isArray(items)) {
    throw new AdminCatalogResponseError(path, "`items` is not an array");
  }

  return items.map((item, index) => {
    if (!guard(item)) {
      throw new AdminCatalogResponseError(path, `item ${index} has an unexpected shape`);
    }
    return item;
  });
}

async function readOne<T>(path: string, options: Parameters<typeof apiRequest>[1], guard: (value: unknown) => value is T): Promise<T> {
  const body = await apiRequest<unknown>(path, { ...options, auth: true });
  if (!isRecord(body) || !guard(body)) {
    throw new AdminCatalogResponseError(path, "the response has an unexpected shape");
  }
  return body;
}

function query(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const serialized = search.toString();
  return serialized ? `?${serialized}` : "";
}

// ---------------------------------------------------------------------------
// Reads — retired rows included
// ---------------------------------------------------------------------------

export function fetchAdminCategories(): Promise<AdminCategory[]> {
  return readItems("/admin/taxonomy/categories", isCategory);
}

export function fetchAdminTypes(categoryId?: string): Promise<AdminType[]> {
  return readItems(`/admin/taxonomy/types${query({ categoryId })}`, isType);
}

export function fetchAdminMakes(): Promise<AdminMake[]> {
  return readItems("/admin/taxonomy/makes", isMake);
}

export function fetchAdminModels(makeId?: string): Promise<AdminModel[]> {
  return readItems(`/admin/taxonomy/models${query({ makeId })}`, isModel);
}

export function fetchAdminBodyTypes(categoryId?: string): Promise<AdminBodyType[]> {
  return readItems(`/admin/taxonomy/body-types${query({ categoryId })}`, isBodyType);
}

export function fetchAdminAttributes(categoryId?: string): Promise<AdminAttribute[]> {
  return readItems(`/admin/taxonomy/attributes${query({ categoryId })}`, isAttribute);
}

export function fetchAdminProvinces(): Promise<AdminProvince[]> {
  return readItems("/admin/locations/provinces", isProvince);
}

export function fetchAdminCities(provinceId?: string): Promise<AdminCity[]> {
  return readItems(`/admin/locations/cities${query({ provinceId })}`, isCity);
}

export function fetchAdminFreeZones(): Promise<AdminFreeZone[]> {
  return readItems("/admin/locations/free-zones", isFreeZone);
}

// ---------------------------------------------------------------------------
// Taxonomy writes
// ---------------------------------------------------------------------------

export interface CategoryInput {
  slug: string;
  name: string;
  sortOrder?: number;
  isActive?: boolean;
}

export type CategoryPatch = Partial<CategoryInput>;

export function createAdminCategory(body: CategoryInput): Promise<AdminCategory> {
  return readOne("/admin/taxonomy/categories", { method: "POST", json: body }, isCategory);
}

export function updateAdminCategory(id: string, body: CategoryPatch): Promise<AdminCategory> {
  return readOne(
    `/admin/taxonomy/categories/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isCategory,
  );
}

export interface TypeInput extends CategoryInput {
  categoryId: string;
}

export type TypePatch = Partial<TypeInput>;

export function createAdminType(body: TypeInput): Promise<AdminType> {
  return readOne("/admin/taxonomy/types", { method: "POST", json: body }, isType);
}

export function updateAdminType(id: string, body: TypePatch): Promise<AdminType> {
  return readOne(
    `/admin/taxonomy/types/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isType,
  );
}

export interface MakeInput {
  slug: string;
  name: string;
  isActive?: boolean;
}

export type MakePatch = Partial<MakeInput>;

export function createAdminMake(body: MakeInput): Promise<AdminMake> {
  return readOne("/admin/taxonomy/makes", { method: "POST", json: body }, isMake);
}

export function updateAdminMake(id: string, body: MakePatch): Promise<AdminMake> {
  return readOne(
    `/admin/taxonomy/makes/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isMake,
  );
}

export interface ModelInput extends MakeInput {
  makeId: string;
  categoryId?: string | null;
}

export type ModelPatch = Partial<ModelInput>;

export function createAdminModel(body: ModelInput): Promise<AdminModel> {
  return readOne("/admin/taxonomy/models", { method: "POST", json: body }, isModel);
}

export function updateAdminModel(id: string, body: ModelPatch): Promise<AdminModel> {
  return readOne(
    `/admin/taxonomy/models/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isModel,
  );
}

export interface BodyTypeInput {
  slug: string;
  name: string;
  categoryId?: string | null;
  sortOrder?: number;
  isActive?: boolean;
}

export type BodyTypePatch = Partial<BodyTypeInput>;

export function createAdminBodyType(body: BodyTypeInput): Promise<AdminBodyType> {
  return readOne("/admin/taxonomy/body-types", { method: "POST", json: body }, isBodyType);
}

export function updateAdminBodyType(id: string, body: BodyTypePatch): Promise<AdminBodyType> {
  return readOne(
    `/admin/taxonomy/body-types/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isBodyType,
  );
}

export interface AttributeInput {
  key: string;
  label: string;
  dataType: AttributeDataType;
  categoryId?: string | null;
  unit?: string | null;
  isFilterable?: boolean;
  sortOrder?: number;
  isActive?: boolean;
}

export interface AttributePatch {
  key?: string;
  label?: string;
  categoryId?: string | null;
  unit?: string | null;
  isFilterable?: boolean;
  sortOrder?: number;
  isActive?: boolean;
}

export function createAdminAttribute(body: AttributeInput): Promise<AdminAttribute> {
  return readOne("/admin/taxonomy/attributes", { method: "POST", json: body }, isAttribute);
}

export function updateAdminAttribute(id: string, body: AttributePatch): Promise<AdminAttribute> {
  return readOne(
    `/admin/taxonomy/attributes/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isAttribute,
  );
}

export interface AttributeOptionInput {
  value: string;
  label: string;
  sortOrder?: number;
}

export interface AttributeOptionPatch {
  value?: string;
  label?: string;
  sortOrder?: number;
}

export function createAdminAttributeOption(
  attributeId: string,
  body: AttributeOptionInput,
): Promise<AdminAttributeOption> {
  return readOne(
    `/admin/taxonomy/attributes/${encodeURIComponent(attributeId)}/options`,
    { method: "POST", json: body },
    isAttributeOption,
  );
}

export function updateAdminAttributeOption(
  attributeId: string,
  optionId: string,
  body: AttributeOptionPatch,
): Promise<AdminAttributeOption> {
  return readOne(
    `/admin/taxonomy/attributes/${encodeURIComponent(attributeId)}/options/${encodeURIComponent(optionId)}`,
    { method: "PATCH", json: body },
    isAttributeOption,
  );
}

// ---------------------------------------------------------------------------
// Location writes
// ---------------------------------------------------------------------------

export interface ProvinceInput {
  slug: string;
  name: string;
}

export type ProvincePatch = Partial<ProvinceInput>;

export function createAdminProvince(body: ProvinceInput): Promise<AdminProvince> {
  return readOne("/admin/locations/provinces", { method: "POST", json: body }, isProvince);
}

export function updateAdminProvince(id: string, body: ProvincePatch): Promise<AdminProvince> {
  return readOne(
    `/admin/locations/provinces/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isProvince,
  );
}

export interface CityInput {
  provinceId: string;
  slug: string;
  name: string;
  isActive?: boolean;
}

export type CityPatch = Partial<CityInput>;

export function createAdminCity(body: CityInput): Promise<AdminCity> {
  return readOne("/admin/locations/cities", { method: "POST", json: body }, isCity);
}

export function updateAdminCity(id: string, body: CityPatch): Promise<AdminCity> {
  return readOne(
    `/admin/locations/cities/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isCity,
  );
}

export interface FreeZoneInput {
  slug: string;
  name: string;
  isActive?: boolean;
}

export type FreeZonePatch = Partial<FreeZoneInput>;

export function createAdminFreeZone(body: FreeZoneInput): Promise<AdminFreeZone> {
  return readOne("/admin/locations/free-zones", { method: "POST", json: body }, isFreeZone);
}

export function updateAdminFreeZone(id: string, body: FreeZonePatch): Promise<AdminFreeZone> {
  return readOne(
    `/admin/locations/free-zones/${encodeURIComponent(id)}`,
    { method: "PATCH", json: body },
    isFreeZone,
  );
}
