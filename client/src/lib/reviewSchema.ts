// client/src/lib/reviewSchema.ts
import { z } from "zod";
export const ReviewSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  subcategory: z.string().min(1),
  rating: z.number().min(0).max(5).optional(),
  brand: z.string().optional(),
  affiliate: z.object({ url: z.string().url().optional() }).optional(),
  media: z.object({ cover: z.string().optional() }).optional(),
  sections: z.array(z.object({
    heading: z.string().optional(),
    body: z.string().min(1)
  })).optional(),
  content: z.array(z.object({
    title: z.string().optional(),
    text: z.string().min(1)
  })).optional()
}).refine(d => d.sections || d.content, { message: "sections or content required" });