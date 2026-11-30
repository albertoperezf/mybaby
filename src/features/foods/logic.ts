import type { Feeding, SolidReaction } from "@/db/types";

export interface Allergen {
  id: string;
  en: string;
  es: string;
  /** Whole words (accent-insensitive). Words of 5+ letters also match as a prefix, so "peanuts" finds "peanut". */
  keywords: string[];
}

// The foods most often named in early-introduction guidance. Informational only.
export const ALLERGENS: Allergen[] = [
  { id: "peanut", en: "Peanut", es: "Cacahuete", keywords: ["peanut", "cacahuete", "cacahuate", "mani"] },
  { id: "egg", en: "Egg", es: "Huevo", keywords: ["egg", "eggs", "huevo", "huevos", "omelette"] },
  { id: "milk", en: "Cow's milk", es: "Leche de vaca", keywords: ["milk", "dairy", "cheese", "yogurt", "yoghurt", "leche", "queso", "yogur", "lacteo"] },
  { id: "wheat", en: "Wheat", es: "Trigo", keywords: ["wheat", "bread", "pasta", "gluten", "trigo", "pan"] },
  { id: "soy", en: "Soy", es: "Soja", keywords: ["soy", "soya", "soja", "tofu"] },
  { id: "fish", en: "Fish", es: "Pescado", keywords: ["fish", "salmon", "tuna", "cod", "pescado", "atun", "merluza"] },
  { id: "shellfish", en: "Shellfish", es: "Marisco", keywords: ["shrimp", "prawn", "crab", "lobster", "shellfish", "gamba", "gambas", "camaron", "cangrejo", "marisco", "mariscos", "langostino"] },
  { id: "treenut", en: "Tree nuts", es: "Frutos secos", keywords: ["almond", "walnut", "cashew", "hazelnut", "pistachio", "pecan", "nut", "nuts", "almendra", "nuez", "anacardo", "avellana", "pistacho"] },
  { id: "sesame", en: "Sesame", es: "Sésamo", keywords: ["sesame", "tahini", "sesamo", "ajonjoli"] },
];

export const COMMON_FOODS = {
  en: ["Banana", "Avocado", "Apple", "Pear", "Sweet potato", "Carrot", "Pumpkin", "Peas", "Broccoli", "Oatmeal", "Rice cereal", "Chicken", "Yogurt", "Egg", "Peanut butter", "Salmon"],
  es: ["Plátano", "Aguacate", "Manzana", "Pera", "Boniato", "Zanahoria", "Calabaza", "Guisantes", "Brócoli", "Avena", "Papilla de arroz", "Pollo", "Yogur", "Huevo", "Crema de cacahuete", "Salmón"],
} as const;

const RANK: Record<SolidReaction, number> = { none: 0, mild: 1, concerning: 2 };

const words = (text: string): string[] =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean);

/** Same food regardless of case, accents and punctuation. */
export const foodKey = (name: string): string => words(name).join(" ") || name.trim().toLowerCase();

/** Allergen ids named in a free-text food, e.g. "Peanut butter toast" -> peanut, wheat. */
export function allergensIn(food: string): string[] {
  const tokens = words(food);
  return ALLERGENS.filter((a) =>
    a.keywords.some((k) => tokens.some((t) => t === k || (k.length >= 5 && t.startsWith(k)))),
  ).map((a) => a.id);
}

const worse = (a?: SolidReaction, b?: SolidReaction): SolidReaction | undefined =>
  a === undefined ? b : b === undefined ? a : RANK[b] > RANK[a] ? b : a;

export interface AllergenStatus {
  allergen: Allergen;
  /** Earliest time this allergen was eaten; undefined if not introduced yet. */
  firstAt?: number;
  times: number;
  worst?: SolidReaction;
}

export function allergenStatuses(solids: Feeding[]): AllergenStatus[] {
  return ALLERGENS.map((allergen) => {
    const hits = solids.filter((f) => f.food && allergensIn(f.food).includes(allergen.id));
    return {
      allergen,
      firstAt: hits.length ? Math.min(...hits.map((f) => f.at)) : undefined,
      times: hits.length,
      worst: hits.reduce<SolidReaction | undefined>((acc, f) => worse(acc, f.reaction), undefined),
    };
  });
}

export interface FoodSummary {
  key: string;
  name: string;
  firstAt: number;
  lastAt: number;
  times: number;
  worst?: SolidReaction;
  allergens: string[];
}

/** One row per distinct food (case and accent insensitive), most recently eaten first. */
export function summarizeFoods(solids: Feeding[]): FoodSummary[] {
  const byKey = new Map<string, FoodSummary>();
  for (const f of solids) {
    const name = f.food?.trim();
    if (!name) continue;
    const key = foodKey(name);
    const cur = byKey.get(key);
    if (!cur) {
      byKey.set(key, { key, name, firstAt: f.at, lastAt: f.at, times: 1, worst: f.reaction, allergens: allergensIn(name) });
    } else {
      cur.times += 1;
      cur.firstAt = Math.min(cur.firstAt, f.at);
      if (f.at > cur.lastAt) {
        cur.lastAt = f.at;
        cur.name = name;
      }
      cur.worst = worse(cur.worst, f.reaction);
    }
  }
  return [...byKey.values()].sort((a, b) => b.lastAt - a.lastAt);
}

/** Recently used foods first, then common first foods not already used (case-insensitive). */
export function foodSuggestions(solids: Feeding[], locale: "en" | "es", limit = 30): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (name: string) => {
    const key = foodKey(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(name);
  };
  summarizeFoods(solids).forEach((f) => add(f.name));
  COMMON_FOODS[locale].forEach(add);
  return out.slice(0, limit);
}
