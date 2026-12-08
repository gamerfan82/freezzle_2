import {
  assertSubmissionAllowed,
  evaluateSubmission,
  selectPublicMedia,
  type MediaLike,
} from './listing-media.policy';
import { MediaPolicyViolationError } from '../marketplace.errors';

function media(overrides: Partial<MediaLike> = {}): MediaLike {
  return {
    id: 'media',
    status: 'APPROVED',
    isPrimary: false,
    mimeType: 'image/jpeg',
    storageKey: 'key',
    purgedAt: null,
    sortOrder: 0,
    ...overrides,
  };
}

describe('media policy — submission gate', () => {
  it('requires at least one image', () => {
    expect(evaluateSubmission([])).toEqual({ ok: false, code: 'NO_MEDIA' });
  });

  it('accepts a listing whose photos are still pending', () => {
    // Photos are never approved on their own: the moderator reviews them with
    // the listing, so their moderation state must not block submission.
    expect(evaluateSubmission([media({ isPrimary: true, status: 'PENDING' })])).toEqual({
      ok: true,
    });
    expect(evaluateSubmission([media({ isPrimary: true, status: 'REJECTED' })])).toEqual({
      ok: true,
    });
  });

  it('accepts a mixed gallery of pending and approved photos', () => {
    const result = evaluateSubmission([
      media({ id: 'primary', isPrimary: true }),
      media({ id: 'secondary', status: 'PENDING', sortOrder: 1 }),
    ]);

    expect(result).toEqual({ ok: true });
  });

  it('ignores purged and storage-less rows when counting photos', () => {
    expect(
      evaluateSubmission([
        media({ purgedAt: new Date(), storageKey: null }),
        media({ storageKey: null }),
      ]),
    ).toEqual({ ok: false, code: 'NO_MEDIA' });
  });

  it('throws a policy error for a rejected submission', () => {
    expect(() => assertSubmissionAllowed([])).toThrow(MediaPolicyViolationError);
  });
});

describe('media policy — public output', () => {
  it('returns only approved, unpurged media in sort order', () => {
    const result = selectPublicMedia([
      media({ id: 'b', sortOrder: 2 }),
      media({ id: 'pending', status: 'PENDING', sortOrder: 0 }),
      media({ id: 'a', sortOrder: 1 }),
      media({ id: 'rejected', status: 'REJECTED', sortOrder: 3 }),
      media({ id: 'purged', purgedAt: new Date(), storageKey: null, sortOrder: 4 }),
      media({ id: 'nullKey', storageKey: null, sortOrder: 5 }),
    ]);

    expect(result.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('never exposes a non-approved primary image', () => {
    const result = selectPublicMedia([media({ isPrimary: true, status: 'PENDING' })]);

    expect(result).toEqual([]);
  });
});
