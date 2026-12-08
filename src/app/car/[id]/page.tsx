import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import CarDetailLoader from "@/components/CarDetailLoader";
import { decodeRouteSlug, detailBackTarget } from "@/lib/detailRoute";

/**
 * Primary vehicle detail page (P4-VEHICLE-VIEW-02).
 *
 * `[id]` is the backend's public listing `slug` — never the database UUID and
 * never a browser-local `my-*` id. The listing is read on the client through
 * the same-origin `/api/v1` proxy, so no listing data is invented on the
 * server and no local catalogue is consulted.
 *
 * Metadata stays generic for that reason: the backend response is not
 * available at build time, and duplicating the API lookup here would add a
 * second, divergent detail path. `/listing/[slug]` remains as the old-link
 * compatibility route.
 */
type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: "آگهی | فری‌زل" };
}

export default async function CarDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const from = typeof query.from === "string" ? query.from : undefined;
  const back = detailBackTarget(from);
  // The route segment is still percent-encoded; the API client encodes once.
  const slug = decodeRouteSlug(id);

  return (
    <div className="min-h-screen">
      <Header />
      <CarDetailLoader slug={slug} backHref={back.href} backLabel={back.label} />
      <Footer />
    </div>
  );
}
