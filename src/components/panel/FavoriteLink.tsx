import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Navigation wrapper for one favorite card (P4-05.3.3).
 *
 * Local favorites keep their existing `/car/[id]` detail link. A public API
 * favorite has no integrated detail page yet, so it renders as a plain,
 * non-interactive block instead of a dead `href="#"` target: same layout, no
 * focusable or clickable navigation element.
 */
export default function FavoriteLink({
  href,
  className,
  linkClassName,
  children,
}: {
  href: string | null;
  className?: string;
  linkClassName?: string;
  children: ReactNode;
}) {
  if (!href) return <div className={className}>{children}</div>;

  return (
    <Link href={href} className={linkClassName ?? className}>
      {children}
    </Link>
  );
}
