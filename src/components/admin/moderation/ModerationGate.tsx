"use client";

/**
 * Moderation access is the same backend-role gate as the admin panel, so it is
 * shared instead of duplicated (P4-ADMIN-01).
 */
export { AdminAccessGate as ModerationGate } from "../AdminAccessGate";
