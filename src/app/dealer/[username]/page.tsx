import { notFound } from "next/navigation";

type PageProps = {
  params: Promise<{ username: string }>;
};

export const metadata = {
  title: "نمایشگاه | فری‌زل",
  robots: { index: false, follow: false },
};

/**
 * P4-10.4.2-E — a legacy dealer slug is not a public page.
 *
 * The dealer page used to read `freezzle_dealers_db` (and to seed a demo dealer
 * on read). Dealer identity has no backend yet, so the route has no public
 * content: it answers 404 instead of exposing local dealer records, contact
 * details or listings.
 */
export default async function DealerPage({ params }: PageProps) {
  await params;
  notFound();
}
