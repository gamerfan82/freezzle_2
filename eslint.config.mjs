/**
 * Minimal flat ESLint config (P4-VEHICLE-VIEW-02.2).
 *
 * `eslint-config-next@16` ships a flat-config array, so the supported setup is a
 * direct spread of it — no legacy `FlatCompat`, no extra rule packages.
 *
 * Only generated output and vendored trees are ignored; no project rule is
 * changed and no formatting rule is introduced.
 */
import next from "eslint-config-next";

const config = [
  ...next,
  {
    ignores: [
      // Generated / build output.
      ".next/**",
      ".catalog-test-build/**",
      "node_modules/**",
      // Backend workspace with its own tooling.
      "apps/api/**",
      // Verification artifacts and screenshots, not application source.
      "p4*-verification/**",
      "docs/**",
      "design/**",
      "freezzle/**",
    ],
  },
];

export default config;
