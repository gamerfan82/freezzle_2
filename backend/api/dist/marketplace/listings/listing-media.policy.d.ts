import type { MediaStatus } from '@prisma/client';
import { type MediaPolicyCode } from '../marketplace.errors';
export interface MediaLike {
    id?: string;
    status: MediaStatus;
    isPrimary: boolean;
    mimeType: string;
    storageKey?: string | null;
    purgedAt?: Date | null;
    sortOrder?: number;
}
export type SubmissionCheck = {
    ok: true;
} | {
    ok: false;
    code: MediaPolicyCode;
};
export declare function isActiveMedia(media: MediaLike): boolean;
export declare function evaluateSubmission(media: readonly MediaLike[]): SubmissionCheck;
export declare function assertSubmissionAllowed(media: readonly MediaLike[]): void;
export declare function selectPublicMedia<T extends MediaLike>(media: readonly T[]): T[];
