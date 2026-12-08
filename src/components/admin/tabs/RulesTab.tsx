"use client";

import { useEffect, useState } from "react";
import {
  getListingRules,
  writeAdminJson,
  logAdminAction,
  type ListingRules,
} from "@/lib/adminConfig";
import { TabHeader, Btn, Input, Checkbox, Card } from "../ui";

const KEY = "freezzle_listing_rules";

export default function RulesTab() {
  const [rules, setRules] = useState<ListingRules>(getListingRules());
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setRules(getListingRules());
  }, []);

  function save() {
    writeAdminJson(KEY, rules);
    logAdminAction("listing_rules", JSON.stringify(rules));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <TabHeader
        title="قوانین آگهی"
        description="TTL، سقف تعداد آگهی و عکس، فیلدهای اجباری."
      />

      <Card className="max-w-lg space-y-4 p-6">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="مدت اعتبار (روز)"
            type="number"
            value={rules.ttlDays}
            onChange={(v) => setRules({ ...rules, ttlDays: Number(v) || 0 })}
          />
          <Input
            label="حداکثر عکس"
            type="number"
            value={rules.maxImages}
            onChange={(v) => setRules({ ...rules, maxImages: Number(v) || 0 })}
          />
          <Input
            label="سقف آگهی کاربر"
            type="number"
            value={rules.maxListingsUser}
            onChange={(v) =>
              setRules({ ...rules, maxListingsUser: Number(v) || 0 })
            }
          />
          <Input
            label="سقف آگهی نمایشگاه"
            type="number"
            value={rules.maxListingsDealer}
            onChange={(v) =>
              setRules({ ...rules, maxListingsDealer: Number(v) || 0 })
            }
          />
        </div>
        <Checkbox
          label="شماره موبایل اجباری"
          checked={rules.requirePhone}
          onChange={(v) => setRules({ ...rules, requirePhone: v })}
        />
        <Checkbox
          label="عکس اجباری"
          checked={rules.requireImages}
          onChange={(v) => setRules({ ...rules, requireImages: v })}
        />
        <Checkbox
          label="انقضای خودکار"
          checked={rules.autoExpire}
          onChange={(v) => setRules({ ...rules, autoExpire: v })}
        />
        <Btn onClick={save}>{saved ? "ذخیره شد ✓" : "ذخیره قوانین"}</Btn>
      </Card>
    </div>
  );
}
