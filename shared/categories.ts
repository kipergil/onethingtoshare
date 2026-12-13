/**
 * Categories (shown as tags) for each kind of pick. One list per kind, defined once:
 * the Directus field's presets, the server's validation, the share reader's choices and
 * the form's tag picker all come from here.
 *
 * Values are stored on a pick as a comma-separated list and filtered with a substring
 * match, so within one kind no value may contain another (a test enforces it).
 */
import type { PickKind } from "./enums.js";

export const MAX_CATEGORIES_PER_PICK = 5;

type Options = ReadonlyArray<readonly [value: string, label: string]>;

const SCREEN_GENRES: Options = [
  ["action", "Action"],
  ["adventure", "Adventure"],
  ["animation", "Animation"],
  ["anime", "Anime"],
  ["comedy", "Comedy"],
  ["crime", "Crime"],
  ["documentary", "Documentary"],
  ["drama", "Drama"],
  ["family", "Family"],
  ["fantasy", "Fantasy"],
  ["period", "Historical"],
  ["horror", "Horror"],
  ["musical", "Musical"],
  ["mystery", "Mystery"],
  ["romance", "Romance"],
  ["scifi", "Sci-fi"],
  ["sport", "Sport"],
  ["thriller", "Thriller"],
  ["war", "War"],
  ["western", "Western"],
];

export const PICK_CATEGORIES: Record<PickKind, Options> = {
  movie: SCREEN_GENRES,
  series: [...SCREEN_GENRES, ["reality", "Reality"], ["sitcom", "Sitcom"], ["miniseries", "Miniseries"]],
  book: [
    ["fiction", "Fiction"],
    ["literary", "Literary"],
    ["crime_thriller", "Crime & thriller"],
    ["scifi", "Sci-fi"],
    ["fantasy", "Fantasy"],
    ["romance", "Romance"],
    ["horror", "Horror"],
    ["historical", "Historical fiction"],
    ["biography", "Biography & memoir"],
    ["history", "History"],
    ["science", "Science"],
    ["business", "Business"],
    ["self_help", "Self-help"],
    ["philosophy", "Philosophy"],
    ["poetry", "Poetry"],
    ["travel", "Travel"],
    ["cookbook", "Cookbook"],
    ["kids", "Children's"],
    ["young_adult", "Young adult"],
    ["graphic_novel", "Graphic novel"],
  ],
  music: [
    ["pop", "Pop"],
    ["rock", "Rock"],
    ["hip_hop", "Hip-hop"],
    ["rnb", "R&B"],
    ["soul", "Soul"],
    ["funk", "Funk"],
    ["electronic", "Electronic"],
    ["dance", "Dance"],
    ["jazz", "Jazz"],
    ["blues", "Blues"],
    ["classical", "Classical"],
    ["folk", "Folk"],
    ["country", "Country"],
    ["reggae", "Reggae"],
    ["latin", "Latin"],
    ["metal", "Metal"],
    ["punk", "Punk"],
    ["indie", "Indie"],
    ["ambient", "Ambient"],
    ["soundtrack", "Soundtrack"],
    ["world", "World"],
  ],
  podcast: [
    ["news", "News"],
    ["comedy", "Comedy"],
    ["true_crime", "True crime"],
    ["history", "History"],
    ["science", "Science"],
    ["technology", "Technology"],
    ["business", "Business"],
    ["culture", "Culture"],
    ["politics", "Politics"],
    ["health", "Health"],
    ["sport", "Sport"],
    ["education", "Education"],
    ["interviews", "Interviews"],
    ["storytelling", "Storytelling"],
    ["music", "Music"],
    ["film_tv", "Film & TV"],
  ],
  place: [
    ["restaurant", "Restaurant"],
    ["cafe", "Café"],
    ["bar", "Bar"],
    ["bakery", "Bakery"],
    ["market", "Market"],
    ["shop", "Shop"],
    ["museum", "Museum"],
    ["gallery", "Gallery"],
    ["park", "Park"],
    ["beach", "Beach"],
    ["viewpoint", "Viewpoint"],
    ["hotel", "Hotel"],
    ["landmark", "Historic site"],
    ["neighbourhood", "Neighbourhood"],
    ["day_trip", "Day trip"],
    ["nightlife", "Nightlife"],
  ],
  service: [
    ["home_repair", "Home repair"],
    ["cleaning", "Cleaning"],
    ["plumbing", "Plumbing"],
    ["electrician", "Electrician"],
    ["removals", "Moving"],
    ["gardening", "Gardening"],
    ["hair_beauty", "Hair & beauty"],
    ["wellness", "Health & wellness"],
    ["fitness", "Fitness"],
    ["dentist", "Dentist"],
    ["doctor", "Doctor"],
    ["pets", "Pets & vet"],
    ["childcare", "Childcare"],
    ["tutoring", "Tutoring"],
    ["legal", "Legal"],
    ["accounting", "Accounting"],
    ["banking", "Banking & finance"],
    ["insurance", "Insurance"],
    ["car_repair", "Car repair"],
    ["delivery", "Delivery"],
    ["tech_support", "Tech support"],
    ["design", "Design"],
    ["photography", "Photography"],
    ["events", "Events"],
    ["travel", "Travel"],
    ["app", "App & subscription"],
  ],
  supermarket_product: [
    ["fruit_veg", "Fruit & veg"],
    ["bakery", "Bakery"],
    ["dairy_eggs", "Dairy & eggs"],
    ["cheese", "Cheese"],
    ["meat", "Meat"],
    ["seafood", "Fish & seafood"],
    ["deli", "Deli"],
    ["frozen", "Frozen"],
    ["pantry", "Pantry"],
    ["cereal", "Breakfast & cereal"],
    ["snacks", "Snacks"],
    ["sweets", "Sweets & chocolate"],
    ["soft_drinks", "Drinks"],
    ["coffee_tea", "Coffee & tea"],
    ["alcohol", "Beer, wine & spirits"],
    ["sauces", "Sauces & condiments"],
    ["spices", "Herbs & spices"],
    ["world_food", "World food"],
    ["plant_based", "Vegan & vegetarian"],
    ["free_from", "Free from"],
    ["baby", "Baby"],
    ["household", "Household"],
    ["personal_care", "Personal care"],
    ["pet_food", "Pet food"],
  ],
};

export function categoryValues(kind: PickKind): string[] {
  return PICK_CATEGORIES[kind].map(([value]) => value);
}

export function categoryLabel(kind: PickKind, value: string): string {
  return PICK_CATEGORIES[kind].find(([v]) => v === value)?.[1] ?? value;
}

export function isCategoryOf(kind: PickKind, value: string): boolean {
  return PICK_CATEGORIES[kind].some(([v]) => v === value);
}

/** Categories of `kind` from `values`, deduplicated, in the order given, at most MAX_CATEGORIES_PER_PICK. Unknown ones are dropped. */
export function keepCategories(kind: PickKind, values: readonly string[] | null | undefined): string[] {
  const out: string[] = [];
  for (const v of values ?? []) {
    if (isCategoryOf(kind, v) && !out.includes(v)) out.push(v);
    if (out.length === MAX_CATEGORIES_PER_PICK) break;
  }
  return out;
}

/** Every value used by any kind, for the Directus field's presets. */
export const ALL_CATEGORY_VALUES: string[] = [...new Set(Object.values(PICK_CATEGORIES).flatMap((o) => o.map(([v]) => v)))].sort();
