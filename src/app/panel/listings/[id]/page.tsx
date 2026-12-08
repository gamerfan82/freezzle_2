import type { Metadata } from "next";

import { PanelServerListingDetail } from "@/components/seller/SellerListingDetail";

/**
 * Seller server listing detail (P4-06.8.3), addressed by the backend listing
 * UUID. The id is validated (and only ever sent to `GET /seller/listings/:id`)
 * inside the client component, which also owns the loading/error states; the
 * public `/car/<slug>` and local `/car/<id>` routes are untouched.
 */
export const metadata: Metadata = {
  title: "جزئیات آگهی سرور | فری‌زل",
};

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function SellerListingDetailPage({ params }: PageProps) {
  const { id } = await params;

  return (
    <div dir="rtl" className="min-h-screen bg-[var(--paper)]">
      <div className="mx-auto w-full max-w-[1180px] px-3.5 py-6 sm:px-5 md:px-7">
        <PanelServerListingDetail listingId={id} />
      </div>
    </div>
  );
}
