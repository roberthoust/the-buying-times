// client/scripts/newReview.js
import fs from "fs";
import path from "path";

const slug = process.argv[2];
if (!slug) {
  console.error("Usage: npm run new:review <slug>");
  process.exit(1);
}

// correct relative paths (no extra "client/")
const dataDir = path.resolve("src/data/reviews");
const imgDir  = path.resolve(`public/images/reviews/${slug}`);

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(imgDir, { recursive: true });

const jsonPath = path.join(dataDir, `${slug}.json`);
if (fs.existsSync(jsonPath)) {
  console.error("Review already exists:", jsonPath);
  process.exit(1);
}

const tpl = {
  slug,
  title: "TITLE",
  category: "tech",
  subcategory: "headphones",
  rating: 4.5,
  brand: "BRAND",
  affiliate: { url: "" },
  media: { cover: `/images/reviews/${slug}/cover.jpg` },
  sections: [
    { heading: "Overview", body: "…" },
    { heading: "Performance", body: "…" },
    { heading: "Value", body: "…" }
  ],
  pros: ["..."],
  cons: ["..."]
};

fs.writeFileSync(jsonPath, JSON.stringify(tpl, null, 2));
console.log("✅ Created:", jsonPath);
console.log("👉 Add cover image at:", path.join(imgDir, "cover.jpg"));