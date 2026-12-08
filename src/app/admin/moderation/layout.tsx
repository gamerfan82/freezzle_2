import type { Metadata } from "next";

import { ModerationGate } from "@/components/admin/moderation/ModerationGate";
import { ModerationShell } from "@/components/admin/moderation/ModerationShell";

export const metadata: Metadata = {
  title: "بازبینی آگهی‌ها | فری‌زل",
  robots: { index: false, follow: false },
};

export default function ModerationLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModerationGate>
      <ModerationShell>{children}</ModerationShell>
    </ModerationGate>
  );
}
