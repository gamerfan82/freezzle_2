import type { Metadata } from "next";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ApiListingDetailLoader from "@/components/ApiListingDetailLoader";
import { detailBackTarget } from "@/lib/detailRoute";

/**
 * Public API listing detail (P4-05.4), addressed by the backend's unique
 * public slug. The local `/car/[id]` route and its resolver are untouched.
 *
 * The page is fetched on the client through the same-origin `/api/v1` proxy;
 * the metadata stays generic because the backend response is not available at
 * build time and no listing data may be invented on the server.
 */
type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: "آگهی | فری‌زل" };
}

export default async function ApiListingDetailPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const query = await searchParams;
  const from = typeof query.from === "string" ? query.from : undefined;
  const back = detailBackTarget(from);

  return (
    <div className="min-h-screen">
      <Header />
      <ApiListingDetailLoader slug={slug} backHref={back.href} backLabel={back.label} />
      <Footer />
    </div>
  );
}
