"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Info,
  Pencil,
  Plus,
  Power,
  Search,
  Settings2,
  Trash2,
} from "lucide-react";

import { faNum, readAdminJson, writeAdminJson } from "@/lib/adminConfig";
import * as catalog from "@/lib/api/adminTaxonomy";
import type {
  AdminAttribute,
  AdminBodyType,
  AdminCategory,
  AdminCity,
  AdminFreeZone,
  AdminMake,
  AdminModel,
  AdminProvince,
  AdminType,
  AttributeDataType,
} from "@/lib/api/adminTaxonomy";
import { ApiError } from "@/lib/api/client";
import {
  Badge,
  Btn,
  Card,
  Checkbox,
  EmptyState,
  Input,
  Modal,
  RefreshBtn,
  Select,
  Spinner,
  TabHeader,
  Table,
} from "../ui";

/**
 * P4-ADMIN-02 — the catalog tab is backed by the admin taxonomy/location API.
 *
 * The legacy localStorage catalogs are no longer the source of truth for the
 * in-scope sections: every list is read from the backend (including retired
 * rows), and every change goes through the guarded admin endpoints. The Gulf
 * countries section is outside this phase and stays local, clearly labelled.
 *
 * A failed request never replaces what is already on screen: rows are only
 * swapped after a successful read, and the last successful list is kept while
 * an error is shown.
 */

type SectionId =
  | "categories"
  | "types"
  | "makes"
  | "models"
  | "bodyTypes"
  | "attributes"
  | "provinces"
  | "cities"
  | "freeZones"
  | "gulf";

const SECTION_TABS: { id: SectionId; label: string }[] = [
  { id: "categories", label: "دسته‌های خودرو" },
  { id: "types", label: "انواع خودرو" },
  { id: "makes", label: "برندها" },
  { id: "models", label: "مدل‌ها" },
  { id: "bodyTypes", label: "انواع بدنه" },
  { id: "attributes", label: "ویژگی‌های فنی" },
  { id: "provinces", label: "استان‌ها" },
  { id: "cities", label: "شهرها" },
  { id: "freeZones", label: "مناطق آزاد" },
  { id: "gulf", label: "کشورهای خلیج (محلی)" },
];

const DATA_TYPE_LABEL: Record<AttributeDataType, string> = {
  STRING: "متنی",
  NUMBER: "عددی",
  BOOLEAN: "بله / خیر",
  ENUM: "فهرستی",
};

interface Row {
  id: string;
  name: string;
  slug: string | null;
  key: string | null;
  active: boolean | null;
  sortOrder: number | null;
  parentId: string | null;
  dataType: AttributeDataType | null;
  optionsCount: number | null;
  data: unknown;
}

interface References {
  categories: AdminCategory[];
  makes: AdminMake[];
  provinces: AdminProvince[];
}

interface EditorState {
  section: SectionId;
  mode: "create" | "edit";
  id?: string;
  original?: unknown;
  name: string;
  slug: string;
  key: string;
  dataType: AttributeDataType;
  unit: string;
  isFilterable: boolean;
  sortOrder: string;
  isActive: boolean;
  parentId: string;
  categoryId: string;
  error: string;
  busy: boolean;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const KEY_PATTERN = /^[a-z0-9][a-z0-9_]*$/;

function catalogErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return "نشست مدیر معتبر نیست. دوباره وارد شوید.";
    if (error.status === 403) return "این حساب اجازه مدیریت کاتالوگ را ندارد.";
    if (error.status === 404) return "رکورد موردنظر پیدا نشد. فهرست را دوباره بارگذاری کنید.";

    const code = error.code ?? "";
    if (code.endsWith("_TAKEN")) return "این نامک یا کلید قبلاً استفاده شده است.";
    if (code.endsWith("_IMMUTABLE")) {
      return "این مقدار پس از استفاده در یک آگهی قفل شده است و قابل تغییر نیست.";
    }
    if (code === "EMPTY_UPDATE") return "تغییری برای ذخیره وجود ندارد.";
    if (code.endsWith("_NOT_FOUND")) return "رکورد والد انتخاب‌شده پیدا نشد.";
    if (code === "VALIDATION_ERROR" && error.field) {
      return `${error.message} (${error.field})`;
    }
    return error.message;
  }

  if (error instanceof catalog.AdminCatalogResponseError) {
    return "پاسخ سرور با ساختار مورد انتظار هم‌خوانی ندارد. داده‌های نمایش‌داده‌شده تغییر نکردند.";
  }

  return "ارتباط با سرور برقرار نشد. داده‌های نمایش‌داده‌شده تغییر نکردند.";
}

async function loadRows(section: SectionId): Promise<Row[]> {
  switch (section) {
    case "categories": {
      const items = await catalog.fetchAdminCategories();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: item.sortOrder,
        parentId: null,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "types": {
      const items = await catalog.fetchAdminTypes();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: item.sortOrder,
        parentId: item.categoryId,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "makes": {
      const items = await catalog.fetchAdminMakes();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: null,
        parentId: null,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "models": {
      const items = await catalog.fetchAdminModels();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: null,
        parentId: item.makeId,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "bodyTypes": {
      const items = await catalog.fetchAdminBodyTypes();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: item.sortOrder,
        parentId: item.categoryId,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "attributes": {
      const items = await catalog.fetchAdminAttributes();
      return items.map((item) => ({
        id: item.id,
        name: item.label,
        slug: null,
        key: item.key,
        active: item.isActive,
        sortOrder: item.sortOrder,
        parentId: item.categoryId,
        dataType: item.dataType,
        optionsCount: item.options.length,
        data: item,
      }));
    }
    case "provinces": {
      const items = await catalog.fetchAdminProvinces();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: null,
        sortOrder: null,
        parentId: null,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "cities": {
      const items = await catalog.fetchAdminCities();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: null,
        parentId: item.provinceId,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "freeZones": {
      const items = await catalog.fetchAdminFreeZones();
      return items.map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        key: null,
        active: item.isActive,
        sortOrder: null,
        parentId: null,
        dataType: null,
        optionsCount: null,
        data: item,
      }));
    }
    case "gulf":
      return [];
  }
}

function parentName(section: SectionId, row: Row, refs: References): string {
  if (!row.parentId) {
    if (section === "models" || section === "bodyTypes" || section === "attributes") {
      return "عمومی";
    }
    return "—";
  }

  if (section === "types" || section === "bodyTypes" || section === "attributes") {
    return refs.categories.find((item) => item.id === row.parentId)?.name ?? row.parentId;
  }
  if (section === "models") {
    return refs.makes.find((item) => item.id === row.parentId)?.name ?? row.parentId;
  }
  if (section === "cities") {
    return refs.provinces.find((item) => item.id === row.parentId)?.name ?? row.parentId;
  }
  return row.parentId;
}

function headersFor(section: SectionId): string[] {
  switch (section) {
    case "categories":
      return ["نام", "نامک", "ترتیب", "وضعیت", "عملیات"];
    case "types":
      return ["نام", "نامک", "دسته والد", "ترتیب", "وضعیت", "عملیات"];
    case "makes":
      return ["نام", "نامک", "وضعیت", "عملیات"];
    case "models":
      return ["نام", "نامک", "برند والد", "وضعیت", "عملیات"];
    case "bodyTypes":
      return ["نام", "نامک", "دسته", "ترتیب", "وضعیت", "عملیات"];
    case "attributes":
      return ["برچسب", "کلید", "نوع", "دسته", "ترتیب", "وضعیت", "عملیات"];
    case "provinces":
      return ["نام", "نامک", "عملیات"];
    case "cities":
      return ["نام", "نامک", "استان", "وضعیت", "عملیات"];
    case "freeZones":
      return ["نام", "نامک", "وضعیت", "عملیات"];
    case "gulf":
      return [];
  }
}

function emptyEditor(section: SectionId): EditorState {
  return {
    section,
    mode: "create",
    name: "",
    slug: "",
    key: "",
    dataType: "STRING",
    unit: "",
    isFilterable: false,
    sortOrder: "0",
    isActive: true,
    parentId: "",
    categoryId: "",
    error: "",
    busy: false,
  };
}

function editorFromRow(section: SectionId, row: Row): EditorState {
  const base = emptyEditor(section);
  const data = row.data;

  switch (section) {
    case "categories": {
      const item = data as AdminCategory;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        sortOrder: String(item.sortOrder),
        isActive: item.isActive,
      };
    }
    case "types": {
      const item = data as AdminType;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        sortOrder: String(item.sortOrder),
        isActive: item.isActive,
        parentId: item.categoryId,
      };
    }
    case "makes": {
      const item = data as AdminMake;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        isActive: item.isActive,
      };
    }
    case "models": {
      const item = data as AdminModel;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        isActive: item.isActive,
        parentId: item.makeId,
        categoryId: item.categoryId ?? "",
      };
    }
    case "bodyTypes": {
      const item = data as AdminBodyType;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        sortOrder: String(item.sortOrder),
        isActive: item.isActive,
        parentId: item.categoryId ?? "",
      };
    }
    case "attributes": {
      const item = data as AdminAttribute;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.label,
        key: item.key,
        dataType: item.dataType,
        unit: item.unit ?? "",
        isFilterable: item.isFilterable,
        sortOrder: String(item.sortOrder),
        isActive: item.isActive,
        parentId: item.categoryId ?? "",
      };
    }
    case "provinces": {
      const item = data as AdminProvince;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
      };
    }
    case "cities": {
      const item = data as AdminCity;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        isActive: item.isActive,
        parentId: item.provinceId,
      };
    }
    case "freeZones": {
      const item = data as AdminFreeZone;
      return {
        ...base,
        mode: "edit",
        id: item.id,
        original: item,
        name: item.name,
        slug: item.slug,
        isActive: item.isActive,
      };
    }
    default:
      return base;
  }
}

function sortOrderValue(input: string): number {
  const parsed = Number.parseInt(input.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function validateEditor(editor: EditorState): string {
  const name = editor.name.trim();
  if (!name) return "نام الزامی است.";
  if (name.length > 100) return "نام بیش از حد طولانی است.";

  if (editor.section === "attributes") {
    if (!KEY_PATTERN.test(editor.key.trim())) {
      return "کلید فقط می‌تواند شامل حروف کوچک لاتین، رقم و زیرخط باشد.";
    }
    return "";
  }

  const slug = editor.slug.trim();
  if (!slug) return "نامک (slug) الزامی است.";
  if (!SLUG_PATTERN.test(slug)) {
    return "نامک فقط می‌تواند شامل حروف کوچک لاتین، رقم و خط تیره باشد.";
  }

  if (editor.section === "types" && !editor.parentId) return "دسته والد را انتخاب کنید.";
  if (editor.section === "models" && !editor.parentId) return "برند والد را انتخاب کنید.";
  if (editor.section === "cities" && !editor.parentId) return "استان را انتخاب کنید.";

  return "";
}

async function saveEditor(editor: EditorState): Promise<void> {
  const name = editor.name.trim();
  const slug = editor.slug.trim();
  const sortOrder = sortOrderValue(editor.sortOrder);

  if (editor.mode === "create") {
    switch (editor.section) {
      case "categories":
        await catalog.createAdminCategory({ slug, name, sortOrder, isActive: editor.isActive });
        return;
      case "types":
        await catalog.createAdminType({
          categoryId: editor.parentId,
          slug,
          name,
          sortOrder,
          isActive: editor.isActive,
        });
        return;
      case "makes":
        await catalog.createAdminMake({ slug, name, isActive: editor.isActive });
        return;
      case "models":
        await catalog.createAdminModel({
          makeId: editor.parentId,
          categoryId: editor.categoryId || null,
          slug,
          name,
          isActive: editor.isActive,
        });
        return;
      case "bodyTypes":
        await catalog.createAdminBodyType({
          categoryId: editor.parentId || null,
          slug,
          name,
          sortOrder,
          isActive: editor.isActive,
        });
        return;
      case "attributes":
        await catalog.createAdminAttribute({
          key: editor.key.trim(),
          label: name,
          dataType: editor.dataType,
          categoryId: editor.parentId || null,
          unit: editor.unit.trim() || null,
          isFilterable: editor.isFilterable,
          sortOrder,
          isActive: editor.isActive,
        });
        return;
      case "provinces":
        await catalog.createAdminProvince({ slug, name });
        return;
      case "cities":
        await catalog.createAdminCity({
          provinceId: editor.parentId,
          slug,
          name,
          isActive: editor.isActive,
        });
        return;
      case "freeZones":
        await catalog.createAdminFreeZone({ slug, name, isActive: editor.isActive });
        return;
      case "gulf":
        return;
    }
  }

  const id = editor.id;
  if (!id) throw new Error("Missing record id");

  switch (editor.section) {
    case "categories": {
      const original = editor.original as AdminCategory;
      const body: catalog.CategoryPatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.sortOrder !== sortOrder) body.sortOrder = sortOrder;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      assertPatch(body);
      await catalog.updateAdminCategory(id, body);
      return;
    }
    case "types": {
      const original = editor.original as AdminType;
      const body: catalog.TypePatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.sortOrder !== sortOrder) body.sortOrder = sortOrder;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      if (original.categoryId !== editor.parentId) body.categoryId = editor.parentId;
      assertPatch(body);
      await catalog.updateAdminType(id, body);
      return;
    }
    case "makes": {
      const original = editor.original as AdminMake;
      const body: catalog.MakePatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      assertPatch(body);
      await catalog.updateAdminMake(id, body);
      return;
    }
    case "models": {
      const original = editor.original as AdminModel;
      const body: catalog.ModelPatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      if (original.makeId !== editor.parentId) body.makeId = editor.parentId;
      if ((original.categoryId ?? "") !== editor.categoryId) {
        body.categoryId = editor.categoryId || null;
      }
      assertPatch(body);
      await catalog.updateAdminModel(id, body);
      return;
    }
    case "bodyTypes": {
      const original = editor.original as AdminBodyType;
      const body: catalog.BodyTypePatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.sortOrder !== sortOrder) body.sortOrder = sortOrder;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      if ((original.categoryId ?? "") !== editor.parentId) {
        body.categoryId = editor.parentId || null;
      }
      assertPatch(body);
      await catalog.updateAdminBodyType(id, body);
      return;
    }
    case "attributes": {
      const original = editor.original as AdminAttribute;
      const body: catalog.AttributePatch = {};
      if (original.label !== name) body.label = name;
      if (original.key !== editor.key.trim()) body.key = editor.key.trim();
      if (original.sortOrder !== sortOrder) body.sortOrder = sortOrder;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      if (original.isFilterable !== editor.isFilterable) body.isFilterable = editor.isFilterable;
      if ((original.unit ?? "") !== editor.unit.trim()) body.unit = editor.unit.trim() || null;
      if ((original.categoryId ?? "") !== editor.parentId) {
        body.categoryId = editor.parentId || null;
      }
      assertPatch(body);
      await catalog.updateAdminAttribute(id, body);
      return;
    }
    case "provinces": {
      const original = editor.original as AdminProvince;
      const body: catalog.ProvincePatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      assertPatch(body);
      await catalog.updateAdminProvince(id, body);
      return;
    }
    case "cities": {
      const original = editor.original as AdminCity;
      const body: catalog.CityPatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      if (original.provinceId !== editor.parentId) body.provinceId = editor.parentId;
      assertPatch(body);
      await catalog.updateAdminCity(id, body);
      return;
    }
    case "freeZones": {
      const original = editor.original as AdminFreeZone;
      const body: catalog.FreeZonePatch = {};
      if (original.name !== name) body.name = name;
      if (original.slug !== slug) body.slug = slug;
      if (original.isActive !== editor.isActive) body.isActive = editor.isActive;
      assertPatch(body);
      await catalog.updateAdminFreeZone(id, body);
      return;
    }
    case "gulf":
      return;
  }
}

function assertPatch(body: object): void {
  if (!Object.values(body).some((value) => value !== undefined)) {
    throw new ApiError(400, "تغییری برای ذخیره وجود ندارد.", { code: "EMPTY_UPDATE" });
  }
}

async function setActive(section: SectionId, id: string, isActive: boolean): Promise<void> {
  switch (section) {
    case "categories":
      await catalog.updateAdminCategory(id, { isActive });
      return;
    case "types":
      await catalog.updateAdminType(id, { isActive });
      return;
    case "makes":
      await catalog.updateAdminMake(id, { isActive });
      return;
    case "models":
      await catalog.updateAdminModel(id, { isActive });
      return;
    case "bodyTypes":
      await catalog.updateAdminBodyType(id, { isActive });
      return;
    case "attributes":
      await catalog.updateAdminAttribute(id, { isActive });
      return;
    case "cities":
      await catalog.updateAdminCity(id, { isActive });
      return;
    case "freeZones":
      await catalog.updateAdminFreeZone(id, { isActive });
      return;
    case "provinces":
    case "gulf":
      return;
  }
}

export default function TaxonomyTab() {
  const [section, setSection] = useState<SectionId>("categories");
  const [rows, setRows] = useState<Row[]>([]);
  const [refs, setRefs] = useState<References>({ categories: [], makes: [], provinces: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refsError, setRefsError] = useState("");
  const [notice, setNotice] = useState("");
  const [actionError, setActionError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [optionsFor, setOptionsFor] = useState<AdminAttribute | null>(null);
  const [busyRow, setBusyRow] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [makeFilter, setMakeFilter] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(200);

  const reload = useCallback(() => setReloadToken((value) => value + 1), []);

  useEffect(() => {
    setQ("");
    setCategoryFilter("");
    setMakeFilter("");
    setProvinceFilter("");
    setVisibleLimit(200);
  }, [section]);

  // Parent pickers: needed for filters and editors on every section.
  useEffect(() => {
    let cancelled = false;

    Promise.all([
      catalog.fetchAdminCategories(),
      catalog.fetchAdminMakes(),
      catalog.fetchAdminProvinces(),
    ])
      .then(([categories, makes, provinces]) => {
        if (cancelled) return;
        setRefs({ categories, makes, provinces });
        setRefsError("");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setRefsError(catalogErrorText(error));
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  // Rows: the last successful list survives a failed refresh.
  useEffect(() => {
    if (section === "gulf") {
      setLoading(false);
      setLoadError("");
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError("");

    loadRows(section)
      .then((items) => {
        if (cancelled) return;
        setRows(items);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(catalogErrorText(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [section, reloadToken]);

  const filtered = useMemo(() => {
    if (section === "gulf") return [];

    let list = rows;

    if (section === "types" && categoryFilter) {
      list = list.filter((row) => row.parentId === categoryFilter);
    }
    if (section === "bodyTypes" && categoryFilter) {
      list = list.filter((row) => row.parentId === categoryFilter);
    }
    if (section === "attributes" && categoryFilter) {
      list = list.filter((row) => row.parentId === categoryFilter);
    }
    if (section === "models" && makeFilter) {
      list = list.filter((row) => row.parentId === makeFilter);
    }
    if (section === "cities" && provinceFilter) {
      list = list.filter((row) => row.parentId === provinceFilter);
    }

    const needle = q.trim().toLowerCase();
    if (!needle) return list;

    return list.filter((row) => {
      const haystack = [
        row.name,
        row.slug ?? "",
        row.key ?? "",
        row.parentId ? parentName(section, row, refs) : "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [rows, section, categoryFilter, makeFilter, provinceFilter, q, refs]);

  const toggleActive = async (row: Row) => {
    if (row.active === null || busyRow) return;
    const next = !row.active;

    if (
      !next &&
      !window.confirm(
        `«${row.name}» غیرفعال شود؟ از فهرست‌های عمومی پنهان می‌شود، اما آگهی‌های موجود دست‌نخورده می‌مانند.`,
      )
    ) {
      return;
    }

    setBusyRow(row.id);
    setActionError("");
    setNotice("");
    try {
      await setActive(section, row.id, next);
      setNotice(next ? "رکورد فعال شد." : "رکورد غیرفعال شد.");
      reload();
    } catch (error) {
      setActionError(catalogErrorText(error));
    } finally {
      setBusyRow(null);
    }
  };

  const submitEditor = async () => {
    if (!editor || editor.busy) return;

    const validation = validateEditor(editor);
    if (validation) {
      setEditor({ ...editor, error: validation });
      return;
    }

    setEditor({ ...editor, busy: true, error: "" });
    setActionError("");
    setNotice("");

    try {
      await saveEditor(editor);
      setEditor(null);
      setNotice(editor.mode === "create" ? "رکورد جدید ثبت شد." : "تغییرات ذخیره شد.");
      reload();
    } catch (error) {
      setEditor((current) =>
        current ? { ...current, busy: false, error: catalogErrorText(error) } : current,
      );
    }
  };

  const toggleLabel = section === "attributes" ? "غیرفعال‌سازی ویژگی" : "غیرفعال‌سازی";

  return (
    <div>
      <TabHeader
        title="کاتالوگ خودرو و موقعیت"
        description="دسته‌ها، انواع، برندها، مدل‌ها، بدنه‌ها، ویژگی‌های فنی و استان/شهر/منطقه آزاد از بک‌اند خوانده و ویرایش می‌شوند. کاتالوگ واردشده بدون بازنویسی یا حذف نمایش داده می‌شود."
        actions={<RefreshBtn onRefresh={reload} label="بروزرسانی از سرور" />}
      />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible [&>button]:shrink-0 [&>button]:whitespace-nowrap">
        {SECTION_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSection(tab.id)}
            className={`rounded-xl px-3 py-2 text-sm ${
              section === tab.id
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-500 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {refsError && (
        <p
          role="alert"
          className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800"
        >
          فهرست‌های والد بارگذاری نشدند؛ فیلترها و انتخاب والد ممکن است ناقص باشند. {refsError}
        </p>
      )}

      {notice && (
        <p
          role="status"
          className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800"
        >
          {notice}
        </p>
      )}

      {section === "gulf" ? (
        <GulfSection onNotice={setNotice} />
      ) : (
        <>
          {actionError && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800"
            >
              {actionError}
            </p>
          )}
          {loadError && (
            <p
              role="alert"
              className="mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-800"
            >
              خواندن این بخش ناموفق بود. فهرست قبلی (اگر وجود دارد) حفظ شده است. {loadError}
            </p>
          )}

          <SectionToolbar
            section={section}
            q={q}
            onQuery={setQ}
            refs={refs}
            categoryFilter={categoryFilter}
            onCategoryFilter={setCategoryFilter}
            makeFilter={makeFilter}
            onMakeFilter={setMakeFilter}
            provinceFilter={provinceFilter}
            onProvinceFilter={setProvinceFilter}
            onCreate={() => setEditor(emptyEditor(section))}
          />

          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge color="blue">{faNum(filtered.length)} رکورد</Badge>
            <span>
              {loading ? "در حال خواندن از سرور…" : "شامل رکوردهای غیرفعال هم هست."}
            </span>
            {loading && <Spinner />}
          </div>

          <Card className="p-0">
            {rows.length === 0 && loading ? (
              <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500">
                <Spinner /> در حال بارگذاری…
              </div>
            ) : rows.length === 0 && !loadError ? (
              <EmptyState text="رکوردی در این بخش ثبت نشده است." />
            ) : filtered.length === 0 ? (
              <EmptyState text="با این فیلتر رکوردی پیدا نشد." />
            ) : (
              <>
                <Table headers={headersFor(section)}>
                  {filtered.slice(0, visibleLimit).map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="px-4 py-3 font-medium text-slate-800">{row.name}</td>

                      {(section === "categories" ||
                        section === "types" ||
                        section === "makes" ||
                        section === "models" ||
                        section === "bodyTypes" ||
                        section === "provinces" ||
                        section === "cities" ||
                        section === "freeZones") && (
                        <td className="px-4 py-3 font-mono text-xs text-slate-500" dir="ltr">
                          {row.slug}
                        </td>
                      )}

                      {section === "attributes" && (
                        <>
                          <td className="px-4 py-3 font-mono text-xs text-slate-500" dir="ltr">
                            {row.key}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {row.dataType ? DATA_TYPE_LABEL[row.dataType] : "—"}
                          </td>
                        </>
                      )}

                      {(section === "types" ||
                        section === "models" ||
                        section === "bodyTypes" ||
                        section === "attributes" ||
                        section === "cities") && (
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {parentName(section, row, refs)}
                        </td>
                      )}

                      {(section === "categories" ||
                        section === "types" ||
                        section === "bodyTypes" ||
                        section === "attributes") && (
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {row.sortOrder === null ? "—" : faNum(row.sortOrder)}
                        </td>
                      )}

                      {(section === "categories" ||
                        section === "types" ||
                        section === "makes" ||
                        section === "models" ||
                        section === "bodyTypes" ||
                        section === "attributes" ||
                        section === "cities" ||
                        section === "freeZones") && (
                        <td className="px-4 py-3">
                          {row.active === null ? (
                            <Badge color="gray">بدون وضعیت</Badge>
                          ) : row.active ? (
                            <Badge color="green">فعال</Badge>
                          ) : (
                            <Badge color="red">غیرفعال</Badge>
                          )}
                        </td>
                      )}

                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Btn
                            size="sm"
                            variant="outline"
                            onClick={() => setEditor(editorFromRow(section, row))}
                          >
                            <Pencil size={12} /> ویرایش
                          </Btn>

                          {row.active !== null && (
                            <Btn
                              size="sm"
                              variant={row.active ? "danger" : "success"}
                              disabled={busyRow !== null}
                              onClick={() => void toggleActive(row)}
                            >
                              <Power size={12} />
                              {row.active ? toggleLabel : "فعال‌سازی"}
                            </Btn>
                          )}

                          {section === "attributes" && (
                            <Btn
                              size="sm"
                              variant="ghost"
                              disabled={row.dataType !== "ENUM"}
                              onClick={() => setOptionsFor(row.data as AdminAttribute)}
                            >
                              <Settings2 size={12} /> گزینه‌ها
                              {row.optionsCount !== null && row.optionsCount > 0
                                ? ` (${faNum(row.optionsCount)})`
                                : ""}
                            </Btn>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </Table>

                {filtered.length > visibleLimit && (
                  <div className="flex justify-center p-4">
                    <Btn variant="outline" onClick={() => setVisibleLimit((value) => value + 200)}>
                      نمایش رکوردهای بیشتر ({faNum(filtered.length - visibleLimit)} باقی‌مانده)
                    </Btn>
                  </div>
                )}
              </>
            )}
          </Card>
        </>
      )}

      <Modal
        open={editor !== null}
        onClose={() => (editor?.busy ? undefined : setEditor(null))}
        title={editor?.mode === "create" ? "افزودن رکورد جدید" : "ویرایش رکورد"}
        wide
      >
        {editor && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submitEditor();
            }}
          >
            <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
              بخش: {SECTION_TABS.find((tab) => tab.id === editor.section)?.label ?? editor.section}
              {editor.mode === "edit" && editor.original
                ? " — مقادیری که در آگهی استفاده شده‌اند ممکن است قفل باشند و سرور آن‌ها را رد کند."
                : ""}
            </p>

            {editor.section === "types" && (
              <Select
                label="دسته والد"
                value={editor.parentId}
                onChange={(value) =>
                  setEditor((current) => (current ? { ...current, parentId: value } : current))
                }
                options={[
                  { value: "", label: "انتخاب دسته" },
                  ...refs.categories.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            )}

            {editor.section === "models" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="برند والد"
                  value={editor.parentId}
                  onChange={(value) =>
                    setEditor((current) => (current ? { ...current, parentId: value } : current))
                  }
                  options={[
                    { value: "", label: "انتخاب برند" },
                    ...refs.makes.map((item) => ({ value: item.id, label: item.name })),
                  ]}
                />
                <Select
                  label="محدوده دسته (اختیاری)"
                  value={editor.categoryId}
                  onChange={(value) =>
                    setEditor((current) => (current ? { ...current, categoryId: value } : current))
                  }
                  options={[
                    { value: "", label: "همه دسته‌ها" },
                    ...refs.categories.map((item) => ({ value: item.id, label: item.name })),
                  ]}
                />
              </div>
            )}

            {(editor.section === "bodyTypes" || editor.section === "attributes") && (
              <Select
                label="دسته (اختیاری — خالی یعنی عمومی)"
                value={editor.parentId}
                onChange={(value) =>
                  setEditor((current) => (current ? { ...current, parentId: value } : current))
                }
                options={[
                  { value: "", label: "عمومی (همه دسته‌ها)" },
                  ...refs.categories.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            )}

            {editor.section === "cities" && (
              <Select
                label="استان"
                value={editor.parentId}
                onChange={(value) =>
                  setEditor((current) => (current ? { ...current, parentId: value } : current))
                }
                options={[
                  { value: "", label: "انتخاب استان" },
                  ...refs.provinces.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label={editor.section === "attributes" ? "برچسب" : "نام"}
                value={editor.name}
                onChange={(value) =>
                  setEditor((current) => (current ? { ...current, name: value } : current))
                }
                placeholder={editor.section === "attributes" ? "مثلاً خانواده رنگ" : "نام نمایشی"}
              />

              {editor.section === "attributes" ? (
                <Input
                  label="کلید (لاتین)"
                  value={editor.key}
                  onChange={(value) =>
                    setEditor((current) => (current ? { ...current, key: value } : current))
                  }
                  placeholder="color_family"
                  dir="ltr"
                />
              ) : (
                <Input
                  label="نامک (slug)"
                  value={editor.slug}
                  onChange={(value) =>
                    setEditor((current) => (current ? { ...current, slug: value } : current))
                  }
                  placeholder="sedan"
                  dir="ltr"
                />
              )}
            </div>

            {editor.section === "attributes" && (
              <div className="grid gap-3 sm:grid-cols-2">
                {editor.mode === "create" ? (
                  <Select
                    label="نوع داده"
                    value={editor.dataType}
                    onChange={(value) =>
                      setEditor((current) =>
                        current ? { ...current, dataType: value as AttributeDataType } : current,
                      )
                    }
                    options={[
                      { value: "STRING", label: "متنی" },
                      { value: "NUMBER", label: "عددی" },
                      { value: "BOOLEAN", label: "بله / خیر" },
                      { value: "ENUM", label: "فهرستی (با گزینه)" },
                    ]}
                  />
                ) : (
                  <div>
                    <p className="mb-1.5 block text-xs font-medium text-slate-600">نوع داده</p>
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
                      {DATA_TYPE_LABEL[editor.dataType]}
                    </p>
                  </div>
                )}
                <Input
                  label="واحد (اختیاری)"
                  value={editor.unit}
                  onChange={(value) =>
                    setEditor((current) => (current ? { ...current, unit: value } : current))
                  }
                  placeholder="km"
                  dir="ltr"
                />
              </div>
            )}

            {(editor.section === "categories" ||
              editor.section === "types" ||
              editor.section === "bodyTypes" ||
              editor.section === "attributes") && (
              <Input
                label="ترتیب نمایش"
                value={editor.sortOrder}
                onChange={(value) =>
                  setEditor((current) => (current ? { ...current, sortOrder: value } : current))
                }
                type="number"
              />
            )}

            {editor.section !== "provinces" && (
              <div className="space-y-2">
                <Checkbox
                  label="فعال (در فهرست‌های عمومی دیده شود)"
                  checked={editor.isActive}
                  onChange={(value) =>
                    setEditor((current) => (current ? { ...current, isActive: value } : current))
                  }
                />
                {editor.section === "attributes" && (
                  <Checkbox
                    label="قابل فیلتر در آینده"
                    checked={editor.isFilterable}
                    onChange={(value) =>
                      setEditor((current) =>
                        current ? { ...current, isFilterable: value } : current,
                      )
                    }
                  />
                )}
              </div>
            )}

            {editor.mode === "edit" && editor.section === "attributes" && (
              <p className="text-[11px] leading-5 text-slate-500">
                نوع داده پس از ثبت قابل تغییر نیست؛ برای تغییر نوع، ویژگی جدید بسازید.
              </p>
            )}

            {editor.error && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {editor.error}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Btn variant="ghost" disabled={editor.busy} onClick={() => setEditor(null)}>
                انصراف
              </Btn>
              <Btn type="submit" disabled={editor.busy}>
                {editor.busy ? "در حال ذخیره…" : "ذخیره"}
              </Btn>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        open={optionsFor !== null}
        onClose={() => setOptionsFor(null)}
        title={optionsFor ? `گزینه‌های «${optionsFor.label}»` : "گزینه‌ها"}
        wide
      >
        {optionsFor && (
          <OptionsEditor attribute={optionsFor} onChanged={reload} />
        )}
      </Modal>
    </div>
  );
}

function SectionToolbar({
  section,
  q,
  onQuery,
  refs,
  categoryFilter,
  onCategoryFilter,
  makeFilter,
  onMakeFilter,
  provinceFilter,
  onProvinceFilter,
  onCreate,
}: {
  section: SectionId;
  q: string;
  onQuery: (value: string) => void;
  refs: References;
  categoryFilter: string;
  onCategoryFilter: (value: string) => void;
  makeFilter: string;
  onMakeFilter: (value: string) => void;
  provinceFilter: string;
  onProvinceFilter: (value: string) => void;
  onCreate: () => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-2">
      {(section === "types" || section === "bodyTypes" || section === "attributes") && (
        <div className="w-full sm:w-56">
          <Select
            label="فیلتر دسته"
            value={categoryFilter}
            onChange={onCategoryFilter}
            options={[
              { value: "", label: "همه دسته‌ها" },
              ...refs.categories.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </div>
      )}

      {section === "models" && (
        <div className="w-full sm:w-56">
          <Select
            label="فیلتر برند"
            value={makeFilter}
            onChange={onMakeFilter}
            options={[
              { value: "", label: "همه برندها" },
              ...refs.makes.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </div>
      )}

      {section === "cities" && (
        <div className="w-full sm:w-56">
          <Select
            label="فیلتر استان"
            value={provinceFilter}
            onChange={onProvinceFilter}
            options={[
              { value: "", label: "همه استان‌ها" },
              ...refs.provinces.map((item) => ({ value: item.id, label: item.name })),
            ]}
          />
        </div>
      )}

      <div className="relative min-w-[160px] flex-1">
        <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input
          value={q}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="جستجوی نام، نامک یا والد…"
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-9 pl-3 text-sm text-slate-800 outline-none focus:border-blue-400"
        />
      </div>

      <Btn onClick={onCreate}>
        <Plus size={14} /> افزودن
      </Btn>
    </div>
  );
}

function OptionsEditor({
  attribute,
  onChanged,
}: {
  attribute: AdminAttribute;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<AdminAttribute["options"]>(attribute.options);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ value: "", label: "", sortOrder: "0" });
  const [creating, setCreating] = useState({ value: "", label: "", sortOrder: "0" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startEdit = (option: AdminAttribute["options"][number]) => {
    setEditing(option.id);
    setDraft({ value: option.value, label: option.label, sortOrder: String(option.sortOrder) });
    setError("");
  };

  const saveOption = async () => {
    if (!editing || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await catalog.updateAdminAttributeOption(attribute.id, editing, {
        value: draft.value.trim(),
        label: draft.label.trim(),
        sortOrder: sortOrderValue(draft.sortOrder),
      });
      setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setEditing(null);
      onChanged();
    } catch (failure) {
      setError(catalogErrorText(failure));
    } finally {
      setBusy(false);
    }
  };

  const addOption = async () => {
    if (busy) return;
    if (!KEY_PATTERN.test(creating.value.trim())) {
      setError("مقدار گزینه فقط می‌تواند شامل حروف کوچک لاتین، رقم و زیرخط باشد.");
      return;
    }
    if (!creating.label.trim()) {
      setError("برچسب گزینه الزامی است.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const created = await catalog.createAdminAttributeOption(attribute.id, {
        value: creating.value.trim(),
        label: creating.label.trim(),
        sortOrder: sortOrderValue(creating.sortOrder),
      });
      setItems((current) => [...current, created]);
      setCreating({ value: "", label: "", sortOrder: "0" });
      onChanged();
    } catch (failure) {
      setError(catalogErrorText(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500">
        گزینه‌ها فقط برای ویژگی‌های فهرستی (ENUM) تعریف می‌شوند. مقدار و برچسبی که در آگهی استفاده
        شده باشد توسط سرور قفل می‌شود.
      </p>

      {items.length === 0 ? (
        <EmptyState text="هنوز گزینه‌ای ثبت نشده است." />
      ) : (
        <div className="space-y-2">
          {items.map((option) => (
            <div
              key={option.id}
              className="rounded-xl border border-slate-200 bg-white p-3 text-sm"
            >
              {editing === option.id ? (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input
                      label="مقدار"
                      value={draft.value}
                      onChange={(value) => setDraft((current) => ({ ...current, value }))}
                      dir="ltr"
                    />
                    <Input
                      label="برچسب"
                      value={draft.label}
                      onChange={(value) => setDraft((current) => ({ ...current, label: value }))}
                    />
                    <Input
                      label="ترتیب"
                      value={draft.sortOrder}
                      onChange={(value) =>
                        setDraft((current) => ({ ...current, sortOrder: value }))
                      }
                      type="number"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Btn size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      انصراف
                    </Btn>
                    <Btn size="sm" disabled={busy} onClick={() => void saveOption()}>
                      ذخیره
                    </Btn>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-800">{option.label}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono" dir="ltr">
                      {option.value}
                    </span>
                    <span>ترتیب {faNum(option.sortOrder)}</span>
                    <Btn size="sm" variant="outline" onClick={() => startEdit(option)}>
                      <Pencil size={12} /> ویرایش
                    </Btn>
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-dashed border-slate-300 p-3">
        <p className="mb-2 text-xs font-medium text-slate-600">افزودن گزینه جدید</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input
            label="مقدار"
            value={creating.value}
            onChange={(value) => setCreating((current) => ({ ...current, value }))}
            placeholder="white"
            dir="ltr"
          />
          <Input
            label="برچسب"
            value={creating.label}
            onChange={(value) => setCreating((current) => ({ ...current, label: value }))}
            placeholder="سفید"
          />
          <Input
            label="ترتیب"
            value={creating.sortOrder}
            onChange={(value) => setCreating((current) => ({ ...current, sortOrder: value }))}
            type="number"
          />
        </div>
        <div className="mt-2 flex justify-end">
          <Btn size="sm" disabled={busy} onClick={() => void addOption()}>
            <Plus size={12} /> افزودن گزینه
          </Btn>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
          {error}
        </p>
      )}
    </div>
  );
}

const GULF_KEY = "freezzle_gulf_countries";

/**
 * Outside P4-ADMIN-02. The Gulf-country list still has no backend model, so it
 * keeps the legacy browser-local behavior and says so explicitly instead of
 * pretending to be server data.
 */
function GulfSection({ onNotice }: { onNotice: (value: string) => void }) {
  const [items, setItems] = useState<string[]>([]);
  const [value, setValue] = useState("");

  useEffect(() => {
    setItems(readAdminJson<string[]>(GULF_KEY) || []);
  }, []);

  const persist = (next: string[]) => {
    writeAdminJson(GULF_KEY, next);
    setItems(next);
  };

  const add = () => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (items.includes(trimmed)) {
      onNotice("این کشور از قبل در فهرست محلی هست.");
      return;
    }
    persist([...items, trimmed]);
    setValue("");
    onNotice("کشور به فهرست محلی اضافه شد (بدون ذخیره در سرور).");
  };

  const remove = (item: string) => {
    if (!window.confirm(`«${item}» از فهرست محلی حذف شود؟`)) return;
    persist(items.filter((entry) => entry !== item));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <Info size={16} className="mt-0.5 shrink-0 text-slate-400" />
        <div>
          <h2 className="text-sm font-bold text-slate-800">کشورهای خلیج — متصل نشده</h2>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            این بخش هنوز به بک‌اند متصل نیست و داده‌ها فقط در localStorage همین مرورگر ذخیره
            می‌شوند. سایر بخش‌های این تب از سرور خوانده می‌شوند.
          </p>
        </div>
      </div>

      <Card className="p-4">
        <div className="mb-3 flex gap-2">
          <Input
            value={value}
            onChange={setValue}
            placeholder="نام کشور (امارات، عمان، …)"
            className="flex-1"
          />
          <Btn onClick={add}>
            <Plus size={14} /> افزودن
          </Btn>
        </div>

        {items.length === 0 ? (
          <EmptyState text="کشوری ثبت نشده است." />
        ) : (
          <div className="flex flex-wrap gap-2">
            {items.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm"
              >
                {item}
                <button
                  onClick={() => remove(item)}
                  className="text-rose-600"
                  aria-label={`حذف ${item}`}
                >
                  <Trash2 size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
