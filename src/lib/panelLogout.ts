/**
 * The single logout sequence used by the user panel (P4-10.4.2-A).
 *
 * The backend session is authoritative, so the panel signs out there first and
 * only then drops the legacy phone / dealer keys that the pre-API panel wrote.
 * The local keys are cleared even when the backend call fails or the network is
 * down, so a dead session can never leave the panel looking signed in.
 */
export async function runPanelLogout(
  logoutBackend: () => Promise<void>,
  clearLegacyAuth: () => void,
): Promise<void> {
  try {
    await logoutBackend();
  } catch {
    // The cookie may already be gone or the request may have failed; the local
    // session still has to be cleared.
  } finally {
    clearLegacyAuth();
  }
}
