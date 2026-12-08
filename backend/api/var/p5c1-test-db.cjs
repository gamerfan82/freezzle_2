/**
 * P5-C1 local verification only.
 *
 * Starts the API against `TEST_DATABASE_URL` from apps/api/.env so the browser
 * check can never touch the development database. The value is never printed;
 * only the resulting database name is logged.
 */
const path = require("node:path");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) {
  throw new Error("TEST_DATABASE_URL is not configured");
}
process.env.DATABASE_URL = testUrl;
process.env.NODE_ENV = process.env.NODE_ENV ?? "development";

const database = (() => {
  try {
    return new URL(testUrl).pathname.replace(/^\//, "");
  } catch {
    return "unknown";
  }
})();
console.log(`[p5c1] API database: ${database}`);
