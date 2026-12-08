"use client";

import { useEffect, useState } from "react";
import {
  readAdminJson,
  writeAdminJson,
  logAdminAction,
  type SeoSettings,
} from "@/lib/adminConfig";
import { TabHeader, Btn, Input, TextArea, Card } from "../ui";

const KEY = "freezzle_seo_settings";

export default function SeoTab() {
  const [seo, setSeo] = useState<SeoSettings>({
    title: "",
    description: "",
    keywords: [],
    ogImage: "",
    robots: "index,follow",
    canonical: "",
  });
  const [keywordsStr, setKeywordsStr] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const data = readAdminJson<SeoSettings>(KEY);
    if (data) {
      setSeo(data);
      setKeywordsStr((data.keywords || []).join(", "));
    }
  }, []);

  function save() {
    const next = {
      ...seo,
      keywords: keywordsStr
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
    };
    writeAdminJson(KEY, next);
    setSeo(next);
    logAdminAction("seo", "به‌روزرسانی سئو");
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <TabHeader title="سئو" description="متادیتای صفحات اصلی سایت." />

      <Card className="max-w-xl space-y-3 p-6">
        <Input
          label="Title"
          value={seo.title}
          onChange={(v) => setSeo({ ...seo, title: v })}
        />
        <TextArea
          label="Description"
          value={seo.description}
          onChange={(v) => setSeo({ ...seo, description: v })}
          rows={3}
        />
        <Input
          label="Keywords (جدا با ویرگول)"
          value={keywordsStr}
          onChange={setKeywordsStr}
        />
        <Input
          label="OG Image URL"
          value={seo.ogImage || ""}
          onChange={(v) => setSeo({ ...seo, ogImage: v })}
        />
        <Input
          label="Robots"
          value={seo.robots || ""}
          onChange={(v) => setSeo({ ...seo, robots: v })}
        />
        <Input
          label="Canonical"
          value={seo.canonical || ""}
          onChange={(v) => setSeo({ ...seo, canonical: v })}
        />
        <Btn onClick={save}>{saved ? "ذخیره شد ✓" : "ذخیره سئو"}</Btn>
      </Card>
    </div>
  );
}
