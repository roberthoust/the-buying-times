    // scripts/splitReviews.js
// Run with: node scripts/splitReviews.js

// scripts/splitReviews.js
// Run with: node scripts/splitReviews.js

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { dirname } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const inputFile = path.resolve(__dirname, "../src/data/reviews.json");
const outputDir = path.resolve(__dirname, "../src/data/reviews");

if (!fs.existsSync(inputFile)) {
  console.error("reviews.json not found at:", inputFile);
  process.exit(1);
}

// Load all reviews
const allReviews = JSON.parse(fs.readFileSync(inputFile, "utf8"));

// Ensure output folder exists
fs.mkdirSync(outputDir, { recursive: true });

allReviews.forEach((review) => {
  // Use slug or fallback to ID/title converted to kebab-case
  const slug =
    review.slug ||
    review.id ||
    review.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const outPath = path.join(outputDir, `${slug}.json`);

  fs.writeFileSync(outPath, JSON.stringify(review, null, 2));
  console.log("Created:", outPath);
});

console.log("✅ Split complete. Reviews saved to:", outputDir);