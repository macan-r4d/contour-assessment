import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

/**
 * Flat config, as eslint-config-next 16 ships it — no `FlatCompat` shim, which
 * is what the starter template used for the v15 eslintrc-style config.
 */
const config = [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "supabase/.temp/**",
      // Generated from the live schema by `npm run db:types`; its formatting
      // is the generator's business, not ours.
      "src/domain/types/database.ts",
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
];

export default config;
