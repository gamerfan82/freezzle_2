import { ModerationDetail } from "@/components/admin/moderation/ModerationDetail";

export default async function ModerationDetailPage({
  params,
}: {
  params: Promise<{ listingId: string }>;
}) {
  const { listingId } = await params;
  return <ModerationDetail listingId={listingId} />;
}
