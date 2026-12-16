/**
 * Seed (run explicitly, never part of apply): the first Collections (Seçkiler) — ready-made
 * feed searches that were checked against the real data before they were added here.
 *
 *   npm --prefix directus run seed:collections [-- --dry-run]
 *
 * Idempotent and additive: a collection is found by its slug and created only when missing.
 * One that already exists is never changed, so edits made in Directus (titles, order, a
 * collection unpublished) are kept. A collection deleted in Directus comes back on the next
 * run, so unpublish one instead of deleting it. Needs an admin token (or a collections
 * editor's): the app's service policy can only read otts_collections.
 */
import { createItem, readItems } from "@directus/sdk";
import { isCategoryOf } from "../../../shared/categories.js";
import { FEED_SORTS, isPickKind, type FeedSort } from "../../../shared/enums.js";
import { adminClient, call, describeError, DRY_RUN } from "../lib/client.js";

interface Seed {
  slug: string;
  emoji: string;
  title: string;
  title_tr: string;
  description: string;
  description_tr: string;
  q?: string;
  types?: string;
  with_image?: boolean;
  sort?: FeedSort;
  featured?: boolean;
}

export const SEED_COLLECTIONS: Seed[] = [
  {
    slug: "turkish-breakfast",
    emoji: "🍳",
    title: "Turkish Breakfast Table",
    title_tr: "Kahvaltı Sofrası",
    description: "Cheeses, olives, spreads and egg dishes for a proper weekend kahvaltı.",
    description_tr: "Hafta sonu kahvaltısı için peynirler, zeytinler, sürmelikler ve yumurtalı tarifler.",
    q: "kahvalti",
    featured: true,
  },
  {
    slug: "turkish-brands",
    emoji: "🇹🇷",
    title: "Turkish Brands in UK Shops",
    title_tr: "Türk Markaları",
    description: "The familiar brands from home that members found on UK shelves, most liked first.",
    description_tr: "Üyelerin İngiltere raflarında bulduğu tanıdık markalar, en beğenilenler önce.",
    types: "supermarket_product:world_food",
    sort: "most_liked",
    featured: true,
  },
  {
    slug: "borek",
    emoji: "🥐",
    title: "All Things Börek",
    title_tr: "Börek Dünyası",
    description: "Ready-made yufka, frozen börek and the recipes people swear by.",
    description_tr: "Hazır yufka, dondurulmuş börek ve vazgeçilmez tarifler.",
    q: "borek",
  },
  {
    slug: "baklava",
    emoji: "🍯",
    title: "Baklava Hunt",
    title_tr: "Baklava Peşinde",
    description: "Where to buy it, what to bake it with, and the members' favourites.",
    description_tr: "Nereden alınır, neyle yapılır ve üyelerin favorileri.",
    q: "baklava",
    sort: "most_liked",
  },
  {
    slug: "bakeries",
    emoji: "🥖",
    title: "Bakeries & Patisseries",
    title_tr: "Fırınlar & Pastaneler",
    description: "Bakeries and patisseries members keep going back to.",
    description_tr: "Üyelerin tekrar tekrar gittiği fırınlar ve pastaneler.",
    types: "place:bakery",
    sort: "most_liked",
    featured: true,
  },
  {
    slug: "quick-dinners",
    emoji: "⏱️",
    title: "Quick Weeknight Dinners",
    title_tr: "Pratik Akşam Yemekleri",
    description: "Recipes that get dinner on the table without a fuss.",
    description_tr: "Akşam yemeğini zahmetsizce sofraya getiren tarifler.",
    types: "recipe:quick",
    sort: "most_liked",
  },
  {
    slug: "turkish-home-cooking",
    emoji: "🍲",
    title: "Turkish Home Cooking",
    title_tr: "Ev Yemekleri",
    description: "Everyday Turkish dishes, the way they're made at home.",
    description_tr: "Evde yapıldığı gibi, her günün Türk yemekleri.",
    types: "recipe:turkish",
  },
  {
    slug: "kitchen-gadgets",
    emoji: "🔌",
    title: "Kitchen Gadgets Worth Buying",
    title_tr: "Alınmaya Değer Mutfak Aletleri",
    description: "Kitchen appliances members actually use, from lahmacun makers to coffee machines.",
    description_tr: "Üyelerin gerçekten kullandığı mutfak aletleri, lahmacun makinesinden kahve makinesine.",
    types: "electronics:kitchen_appliances",
    with_image: true,
    sort: "most_liked",
  },
  {
    slug: "cheese-counter",
    emoji: "🧀",
    title: "Cheese Counter",
    title_tr: "Peynir Tezgâhı",
    description: "Turkish and British cheeses worth a place in the fridge.",
    description_tr: "Buzdolabında yer açmaya değer Türk ve İngiliz peynirleri.",
    types: "supermarket_product:cheese",
    sort: "most_liked",
  },
  {
    slug: "coffee-tea",
    emoji: "☕",
    title: "Coffee & Tea Shelf",
    title_tr: "Kahve & Çay Rafı",
    description: "Black tea for the çaydanlık, Turkish coffee and the beans people rate.",
    description_tr: "Çaydanlık için siyah çay, Türk kahvesi ve beğenilen kahve çekirdekleri.",
    types: "supermarket_product:coffee_tea",
    sort: "most_liked",
  },
  {
    slug: "olive-oils",
    emoji: "🫒",
    title: "Best Olive Oils",
    title_tr: "En İyi Zeytinyağları",
    description: "Early-harvest and everyday olive oils members recommend.",
    description_tr: "Üyelerin önerdiği erken hasat ve günlük zeytinyağları.",
    q: "zeytinyagi",
  },
  {
    slug: "honey",
    emoji: "🐝",
    title: "Honey Picks",
    title_tr: "Bal Seçkisi",
    description: "Pine, flower and comb honeys, Turkish and local.",
    description_tr: "Çam, çiçek ve karakovan balları; Türk ve yerel.",
    q: "honey",
  },
  {
    slug: "sucuk",
    emoji: "🌭",
    title: "Sucuk Corner",
    title_tr: "Sucuk Köşesi",
    description: "The sucuk members rate, and where to find it.",
    description_tr: "Üyelerin beğendiği sucuklar ve nereden bulunacağı.",
    q: "sucuk",
    sort: "most_liked",
  },
  {
    slug: "kebab",
    emoji: "🍢",
    title: "Kebab & Ocakbaşı",
    title_tr: "Kebapçılar & Ocakbaşı",
    description: "Kebab houses and grills members recommend.",
    description_tr: "Üyelerin önerdiği kebapçılar ve ocakbaşları.",
    q: "kebab",
    types: "place",
    sort: "most_liked",
  },
  {
    slug: "lahmacun-pide",
    emoji: "🫓",
    title: "Lahmacun & Pide",
    title_tr: "Lahmacun & Pide",
    description: "Recipes, places and the right flour for lahmacun night.",
    description_tr: "Lahmacun gecesi için tarifler, mekânlar ve doğru un.",
    q: "lahmacun",
  },
  {
    slug: "delivered",
    emoji: "📦",
    title: "Delivered to Your Door",
    title_tr: "Kapına Gelsin",
    description: "Online shops and delivery services members order from again.",
    description_tr: "Üyelerin tekrar sipariş verdiği online dükkânlar ve teslimat hizmetleri.",
    types: "service:delivery",
    sort: "most_liked",
  },
  {
    slug: "turkish-supermarkets",
    emoji: "🧺",
    title: "Turkish Supermarkets",
    title_tr: "Türk Marketleri",
    description: "Turkish grocers and supermarkets across the UK: local shops to visit and online stores that deliver.",
    description_tr: "İngiltere'deki Türk marketleri: gidip alışveriş yapabileceğin dükkânlar ve kapına getiren online marketler.",
    q: "turkish grocer",
    types: "service:delivery,place:shop,place:market",
    sort: "best",
  },
  {
    slug: "shops-markets",
    emoji: "🛒",
    title: "Shops & Markets",
    title_tr: "Dükkânlar & Pazarlar",
    description: "Food halls, delis and markets worth the trip.",
    description_tr: "Gitmeye değer yemek pazarları, şarküteriler ve pazarlar.",
    types: "place:shop,place:market",
  },
  {
    slug: "turkish-desserts",
    emoji: "🍮",
    title: "Turkish Desserts",
    title_tr: "Tatlılar",
    description: "Şekerpare, sütlü tatlılar and cakes, with photos.",
    description_tr: "Şekerpare, sütlü tatlılar ve kekler, fotoğraflarıyla.",
    types: "recipe:dessert",
    with_image: true,
    sort: "most_liked",
  },
  {
    slug: "zeytinyagli-veggie",
    emoji: "🥗",
    title: "Zeytinyağlı & Veggie Dishes",
    title_tr: "Zeytinyağlılar & Sebze Yemekleri",
    description: "Olive-oil dishes, mezes and vegetarian recipes.",
    description_tr: "Zeytinyağlılar, mezeler ve vejetaryen tarifler.",
    types: "recipe:vegetarian,recipe:vegan",
    sort: "most_liked",
  },
  {
    slug: "freezer-heroes",
    emoji: "🧊",
    title: "Freezer Heroes",
    title_tr: "Dondurucu Kurtarıcıları",
    description: "Frozen buys that save a busy evening.",
    description_tr: "Yoğun bir akşamı kurtaran dondurulmuş ürünler.",
    types: "supermarket_product:frozen",
    sort: "most_liked",
  },
  {
    slug: "pistachio",
    emoji: "💚",
    title: "Pistachio Everything",
    title_tr: "Her Şey Fıstıklı",
    description: "Antep pistachios, pistachio cream and everything in between.",
    description_tr: "Antep fıstığı, fıstık kreması ve aradaki her şey.",
    q: "pistachio",
    sort: "most_liked",
  },
  {
    slug: "day-trips",
    emoji: "🌳",
    title: "Day Trips & Views",
    title_tr: "Günübirlik Geziler & Manzaralar",
    description: "Parks, viewpoints, beaches and day trips for a free weekend.",
    description_tr: "Boş bir hafta sonu için parklar, manzaralar, plajlar ve günübirlik geziler.",
    types: "place:day_trip,place:viewpoint,place:park,place:beach",
  },
  {
    slug: "mangal",
    emoji: "🔥",
    title: "Mangal & Barbecue",
    title_tr: "Mangal Keyfi",
    description: "Grills, charcoal and the cuts that make a good mangal.",
    description_tr: "İyi bir mangal için ızgaralar, kömür ve etler.",
    q: "mangal",
  },
  {
    slug: "lidl-gems",
    emoji: "🟡",
    title: "Lidl Gems",
    title_tr: "Lidl'ın Gizli Hazineleri",
    description: "The Lidl finds members can't stop recommending.",
    description_tr: "Üyelerin önermekten vazgeçemediği Lidl ürünleri.",
    q: "lidl",
    sort: "most_liked",
  },
  {
    slug: "costco-finds",
    emoji: "🏬",
    title: "Costco Finds",
    title_tr: "Costco Bulguları",
    description: "What's worth the bulk buy at Costco.",
    description_tr: "Costco'da toplu almaya değenler.",
    q: "costco",
    sort: "most_liked",
  },
];

/** Every seed must be a valid feed search: known types and tags, a known sort, a clean slug. */
export function seedProblems(seeds: Seed[] = SEED_COLLECTIONS): string[] {
  const out: string[] = [];
  const slugs = new Set<string>();
  for (const s of seeds) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug)) out.push(`${s.slug}: bad slug`);
    if (slugs.has(s.slug)) out.push(`${s.slug}: duplicate slug`);
    slugs.add(s.slug);
    if (s.sort && !FEED_SORTS.includes(s.sort)) out.push(`${s.slug}: unknown sort`);
    for (const t of (s.types ?? "").split(",").filter(Boolean)) {
      const [kind, tag] = t.split(":");
      if (!isPickKind(kind) || (tag && !isCategoryOf(kind, tag))) out.push(`${s.slug}: unknown type or tag ${t}`);
    }
    if (!s.q && !s.types) out.push(`${s.slug}: no search words and no types`);
  }
  return out;
}

async function main() {
  const problems = seedProblems();
  if (problems.length) throw new Error(problems.join("; "));
  const client = adminClient();
  const existing = await call<Array<{ slug: string }>>(client, readItems("otts_collections" as never, { fields: ["slug"], limit: -1 } as never));
  const have = new Set(existing.map((r) => r.slug));
  let created = 0;
  for (const [i, s] of SEED_COLLECTIONS.entries()) {
    if (have.has(s.slug)) continue;
    created++;
    console.log(`${DRY_RUN ? "PLAN  " : "CREATE"} collection ${s.slug}`);
    if (DRY_RUN) continue;
    await call(
      client,
      createItem("otts_collections" as never, {
        status: "published",
        position: (i + 1) * 10,
        slug: s.slug,
        emoji: s.emoji,
        title: s.title,
        title_tr: s.title_tr,
        description: s.description,
        description_tr: s.description_tr,
        q: s.q ?? null,
        types: s.types ?? null,
        with_image: s.with_image ?? false,
        with_link: false,
        sort: s.sort ?? "best",
        featured: s.featured ?? false,
      } as never),
    );
  }
  console.log(created === 0 ? "Collections are all there — no changes." : `${DRY_RUN ? "Would create" : "Created"} ${created} collection(s).`);
}

// Only when run as a script (the test imports the list).
if (process.argv[1]?.endsWith("collections.ts")) {
  main().catch((err) => {
    console.error("seed:collections failed:", describeError(err));
    process.exit(1);
  });
}
