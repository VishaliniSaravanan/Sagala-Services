import { Category, Offer, Product, Shop, Variant } from '../types';

export type SearchMatchType = 'exact' | 'brand_model' | 'visual' | 'alternative';

export interface ProductSearchResult {
  product: Product;
  shop: Shop;
  category?: Category;
  variants: Variant[];
  offer?: Offer;
  matchType: SearchMatchType;
  score: number;
  reason: string;
}

const SYNONYMS: Record<string, string[]> = {
  tv: ['television', 'smart tv', 'led tv', 'telly', 'டிவி', 'தொலைக்காட்சி'],
  television: ['tv', 'smart tv', 'led tv', 'டிவி', 'தொலைக்காட்சி'],
  'smart tv': ['tv', 'television', 'led tv', '4k tv', 'டிவி', 'சமார்ட் டிவி'],
  earphone: ['earphones', 'earbuds', 'headphone', 'headphones', 'wireless earphones', 'tws', 'headset', 'ஹெட்ஃபோன்', 'காது'],
  earphones: ['earphone', 'earbuds', 'headphone', 'headphones', 'wireless earphones', 'tws', 'ஹெட்ஃபோன்'],
  'காதணி': ['earphone', 'earphones', 'earbuds', 'headphones', 'காது மொபைல்', 'ஹெட்ஃபோன்'],
  'காதுகள்': ['earphone', 'earphones', 'earbuds', 'headphones', 'காது'],
  'டிவி': ['tv', 'television', 'smart tv', 'led tv', 'தொலைக்காட்சி'],
  'தொலைக்காட்சி': ['tv', 'television', 'smart tv', 'led tv', 'டிவி'],
  earbud: ['earbuds', 'earphone', 'earphones', 'tws', 'wireless earphones'],
  earbuds: ['earbud', 'earphone', 'earphones', 'tws', 'wireless earphones'],
  phone: ['mobile', 'smartphone', 'cell phone', 'handset', 'மொபைல்', 'கைபேசி'],
  mobile: ['phone', 'smartphone', 'cell phone', 'மொபைல்', 'கைபேசி'],
  mobilephone: ['phone', 'mobile', 'smartphone', 'மொபைல்', 'கைபேசி'],
  rice: ['ponni rice', 'grain', 'அரிசி'],
  gift: ['present', 'birthday', 'photo frame', 'அன்பளிப்பு', 'பரிசு'],
  furniture: ['dining', 'teak', 'chair', 'table', 'சாமான்கள்'],
  saree: ['silk saree', 'kanchipuram', 'pattu', 'பட்டு சேலை', 'சேலை'],
  oil: ['gingelly', 'sesame', 'groundnut', 'cold pressed', 'எண்ணெய்'],
  drill: ['impact drill', 'drilling machine', 'power tool', 'டிரில்'],
  washingmachine: ['washing machine', 'washer', 'laundry', 'சலவை இயந்திரம்']
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[₹,%\-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandQuery(query: string): string[] {
  const normalized = normalizeText(query);
  const words = normalized.split(' ').filter(Boolean);
  const expanded = new Set([normalized, ...words]);
  words.forEach((word) => {
    const direct = SYNONYMS[word];
    if (direct) direct.forEach((item) => expanded.add(normalizeText(item)));
  });
  Object.entries(SYNONYMS).forEach(([key, values]) => {
    if (normalized.includes(key) || values.some((value) => normalized.includes(value))) {
      expanded.add(normalizeText(key));
      values.forEach((value) => expanded.add(normalizeText(value)));
    }
  });
  return [...expanded];
}

function levenshtein(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = previous[j];
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = old;
    }
  }
  return previous[b.length];
}

function fuzzyWordMatch(queryWord: string, haystackWords: string[]): boolean {
  if (queryWord.length < 3) return false;
  if (haystackWords.includes(queryWord)) return true;
  return haystackWords.some((word) => {
    if (!word || word.length < 3) return false;
    if (word.startsWith(queryWord) || queryWord.startsWith(word)) return true;
    return levenshtein(queryWord, word) <= (queryWord.length >= 7 ? 2 : 1);
  });
}

export function parseNaturalQuery(query: string): { budget?: number; categoryId?: string } {
  const normalized = normalizeText(query);
  const amountMatch = normalized.match(/(?:under|below|less than|budget|₹|\s)(\d[\d,]*)/);
  const budget = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : undefined;

  const categoryHints: Array<[string[], string]> = [
    [['phone', 'mobile', 'laptop', 'electronics'], 'cat-elec'],
    [['dress', 'clothes', 'clothing', 'saree', 'silk', 'fashion', 'shirt'], 'cat-cloth'],
    [['grocery', 'rice', 'groceries', 'food'], 'cat-groc'],
    [['appliance', 'washing machine', 'tv', 'television', 'refrigerator', 'டிவி', 'தொலைக்காட்சி'], 'cat-appl'],
    [['earphone', 'earphones', 'earbud', 'earbuds', 'headphone', 'headphones', 'tws', 'ஹெட்ஃபோன்', 'காதணி'], 'cat-elec'],
    [['furniture', 'dining', 'chair', 'sofa', 'teak'], 'cat-furn'],
    [['gift', 'birthday', 'frame'], 'cat-gift'],
    [['hardware', 'drill', 'tools'], 'cat-hard'],
    [['oil', 'agro', 'gingelly', 'groundnut'], 'cat-agro']
  ];

  for (const [hints, categoryId] of categoryHints) {
    if (hints.some((hint) => normalized.includes(hint))) return { budget, categoryId };
  }
  return { budget };
}

export function searchProducts(
  query: string,
  products: Product[],
  variants: Variant[],
  shops: Shop[],
  categories: Category[],
  offers: Offer[],
  visualTerms: string[] = []
): ProductSearchResult[] {
  const normalized = normalizeText(query);
  const expandedQuery = expandQuery(normalized);
  const parsed = parseNaturalQuery(normalized);
  const visualNormalized = visualTerms.join(' ').toLowerCase();

  const mapped: Array<ProductSearchResult | null> = products
    .map((product) => {
      const shop = shops.find((s) => s.id === product.shop_id);
      if (!shop || shop.status !== 'approved') return null;
      const category = categories.find((c) => c.id === (product.category_id || shop.category_id));
      const productVariants = variants.filter((v) => v.product_id === product.id);
      const offer = offers.find((o) =>
        o.product_id === product.id && o.is_active &&
        new Date(o.starts_at).getTime() <= Date.now() &&
        new Date(o.ends_at).getTime() >= Date.now()
      );

      const haystack = [
        product.name,
        product.description || '',
        shop.name,
        category?.name_en || '',
        category?.name_ta || '',
        offer?.title || '',
        offer?.description || '',
        ...productVariants.map((v) => v.label)
      ].join(' ').toLowerCase().normalize('NFKC');
      const haystackWords = haystack.split(/\s+/);

      let score = 0;
      let matchType: SearchMatchType = 'alternative';
      let reason = 'Relevant alternative';

      if (normalized) {
        const exactExpandedMatch = expandedQuery.some((term) => {
          if (term.length < 2) return false;
          if (term.length === 2) {
            const exactWords = haystackWords.some((word) => word === term);
            return exactWords || normalizeText(product.name).split(' ').includes(term);
          }
          return product.name.toLowerCase().includes(term) || haystack.includes(term);
        });
        if (normalized === normalizeText(product.name) || exactExpandedMatch) {
          score += 100;
          matchType = 'exact';
          reason = 'Exact product match';
        } else {
          const words = normalized
            .replace(/[^\p{L}\p{N}\s]/gu, ' ')
            .split(/\s+/)
            .filter((word) => word.length > 2 && !['under', 'below', 'with', 'for', 'from'].includes(word));
          const expandedWords = [...new Set([
            ...words,
            ...expandedQuery.flatMap((term) => term.split(' '))
          ])];
          const matches = expandedWords.filter((word) =>
            haystack.includes(word) || fuzzyWordMatch(word, haystackWords)
          ).length;
          score += matches * 18;
          if (matches >= 2) {
            matchType = 'brand_model';
            reason = 'Same brand, model or category';
          }
        }
      }

      if (parsed.categoryId && (product.category_id === parsed.categoryId || shop.category_id === parsed.categoryId)) {
        score += 30;
        if (matchType === 'alternative') {
          matchType = 'brand_model';
          reason = 'Relevant category match';
        }
      }

      if (parsed.budget) {
        const cheapest = productVariants.length
          ? Math.min(...productVariants.map((v) => v.price))
          : offer?.offer_price || 0;
        if (cheapest > 0 && cheapest <= parsed.budget) {
          score += 25;
        } else {
          score -= 15;
        }
      }

      if (visualNormalized) {
        const visualWords = visualNormalized.split(/\s+/).filter((word) => word.length > 3);
        const visualMatches = visualWords.filter((word) => haystack.includes(word)).length;
        if (visualMatches > 0) {
          score += visualMatches * 20;
          if (matchType === 'alternative') {
            matchType = 'visual';
            reason = 'Visually similar or category-based match';
          }
        }
      }

      if (!normalized && !visualNormalized) {
        score = offer?.is_featured ? 20 : 10;
        matchType = 'alternative';
        reason = 'Popular product';
      }

      return { product, shop, category, variants: productVariants, offer, matchType, score, reason };
    });

  return mapped
    .filter((result): result is ProductSearchResult => result !== null)
    .filter((result) => result.score > 0)
    .sort((a, b) => {
      const rank = { exact: 0, brand_model: 1, visual: 2, alternative: 3 };
      return rank[a.matchType] - rank[b.matchType] || b.score - a.score;
    });
}
