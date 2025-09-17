// client/src/lib/reviews.ts
export type Review = {
  id?: string;
  slug: string;
  title: string;
  rating?: number;
  media?: { cover?: string };
  sections?: { heading?: string; body: string }[];
  pros?: string[];
  cons?: string[];
};

const files = import.meta.glob("../data/reviews/*.json", { eager: true, import: "default" });

const all: Review[] = Object.values(files).map((r: any) => ({
  ...r,
  slug: r.slug ?? r.id,
}));

export function getAllReviews(): Review[] { return all; }
export function getReview(slug: string): Review | undefined { return all.find(r => r.slug === slug); }