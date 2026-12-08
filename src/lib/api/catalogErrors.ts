/**
 * Error raised when the API answered successfully but the payload does not
 * match the documented public contract.
 *
 * Kept separate from `ApiError` on purpose: `ApiError` means "the request
 * failed", this means "the request succeeded but the response is unusable".
 * Neither is ever converted into an empty successful result.
 */
export class CatalogResponseError extends Error {
  readonly path: string;
  readonly detail: string;

  constructor(path: string, detail: string) {
    super(`Unexpected public catalog response from ${path}: ${detail}`);
    this.name = "CatalogResponseError";
    this.path = path;
    this.detail = detail;
  }
}
