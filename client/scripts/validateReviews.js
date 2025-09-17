// client/scripts/validateReviews.js
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

// Resolve relative to this script
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dir = path.resolve(__dirname, "../src/data/reviews");
const pub = path.resolve(__dirname, "../public");

// Use --fix to persist missing slugs back to files
const AUTO_FIX = process.argv.includes("--fix");

// Schema: slug optional. We’ll derive from filename if missing.
const ReviewSchema = z.object({
  slug: z.string().min(1).optional(),
  title: z.string().min(1),
  category: z.string().min(1),
  subcategory: z.string().min(1),
  rating: z.number().min(0).max(5).optional(),
  brand: z.string().optional(),
  affiliate: z.object({ url: z.string().url().optional() }).optional(),
  media: z.object({ cover: z.string().optional() }).optional(),
  sections: z.array(z.object({ heading: z.string().optional(), body: z.string().min(1) })).optional(),
  content: z.array(z.object({ title: z.string().optional(), text: z.string().min(1) })).optional(),
  pros: z.array(z.string()).optional(),
  cons: z.array(z.string()).optional(),
}).refine(d => d.sections || d.content, { message: "sections or content required" });

if (!fs.existsSync(dir)) { console.error("Reviews directory not found:", dir); process.exit(1); }
if (!fs.existsSync(pub)) { console.error("Public directory not found:", pub); process.exit(1); }

let ok = 0, bad = 0, fixed = 0;
const files = fs.readdirSync(dir).filter(f => f.endsWith(".json"));
if (files.length === 0) console.warn("No review JSON files found in:", dir);

for (const f of files) {
  const p = path.join(dir, f);
  try {
    const r = JSON.parse(fs.readFileSync(p, "utf8"));
    // Validate shape (slug may be missing)
    ReviewSchema.parse(r);

    // Derive slug from filename or id if missing
    const filenameSlug = f.replace(/\.json$/, "");
    const slug = r.slug ?? r.id ?? filenameSlug;

    // Optionally write slug back to file
    if (!r.slug && AUTO_FIX) {
      fs.writeFileSync(p, JSON.stringify({ ...r, slug }, null, 2));
      fixed++;
    }

    // Cover check
    const cover = r.media?.cover ?? `/images/reviews/${slug}/cover.jpg`;
    const coverPath = path.join(pub, cover.replace(/^\//, ""));
    if (!fs.existsSync(coverPath)) {
      console.warn("Missing cover:", cover, "for", slug);
      bad++;
    } else {
      ok++;
    }
  } catch (e) {
    const msg = Array.isArray(e?.errors)
      ? e.errors.map(er => er.message).join("; ")
      : (e instanceof SyntaxError ? "Invalid JSON" : e?.message) || "Unknown error";
    console.error("Invalid:", f, "-", msg);
    bad++;
  }
}

if (AUTO_FIX) console.log(`Auto-fixed slug in ${fixed} file(s).`);
console.log(`Valid covers: ${ok}, Issues: ${bad}`);
process.exit(bad ? 1 : 0);