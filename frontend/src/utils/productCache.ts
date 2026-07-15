import { Product } from "@/types";

const CACHE_KEY = "era_mart_product_cache";

export function cacheProducts(products: Product[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ products, cachedAt: new Date().toISOString() }));
  } catch {
    // Storage full or unavailable — caching is a best-effort convenience, not critical
  }
}

export function getCachedProducts(): { products: Product[]; cachedAt: string } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
