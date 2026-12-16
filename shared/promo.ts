/**
 * "Our own projects" on the How it works page. Plain data, edited by hand: set `visible` to false to
 * hide a project or the Ko-fi card, or `section.visible` to hide the whole section. When nothing is
 * left to show, the section hides itself (see promoContent).
 */

export interface PromoProject {
  id: string;
  emoji: string;
  title: string;
  description: string;
  url: string;
  visible: boolean;
}

export interface PromoKofi {
  visible: boolean;
  url: string;
  label: string;
  text: string;
}

export interface PromoSection {
  visible: boolean;
  title: string;
  intro: string;
  projects: PromoProject[];
  kofi: PromoKofi;
}

export const PROMO: PromoSection = {
  visible: true,
  title: "Other projects",
  intro:
    "A few projects I have built for the Turkish community, outside Oburpedia.",
  projects: [
    {
      id: "turkish-events-uk",
      emoji: "🎉",
      title: "Turkish Events UK",
      description:
        "Turkish events across the UK in one place: concerts, talks, film, sport and community gatherings.",
      url: "https://github.com/kipergil/turkish-events-uk",
      visible: true,
    },
    {
      id: "turkish-health-network-uk",
      emoji: "🩺",
      title: "Turkish Health Network UK",
      description:
        "A directory and map of Turkish-speaking doctors, dentists, therapists, clinics and pharmacies across the UK.",
      url: "https://github.com/kipergil/turkish-health-network-uk",
      visible: true,
    },
    {
      id: "michelin-guide-turkiye-2027",
      emoji: "⭐",
      title: "Michelin Guide Türkiye 2027",
      description:
        "An interactive map of all 286 restaurants in the Michelin Guide Türkiye 2027, searchable by city, region and award.",
      url: "https://github.com/kipergil/michelin-guide-turkiye-2027",
      visible: true,
    },
    {
      id: "london-tourist-guide",
      emoji: "🗺️",
      title: "London Guide",
      description:
        "A short guide to the places to see and things to do in London.",
      url: "https://github.com/kipergil/london-tourist-guide",
      visible: true,
    },
    {
      id: "snapsteal",
      emoji: "📸",
      title: "SnapSteal",
      description:
        "See it, snap it, steal the look: snap any outfit and SnapSteal tags every piece, with the closest match, cheaper lookalikes and pre-loved finds at UK and Turkish shops.",
      url: "https://snapsteal.xyz",
      visible: true,
    },
    {
      id: "oburlar-favori-mekanlar",
      emoji: "🍽️",
      title: "Oburlar Favourite Places",
      description:
        "535 places recommended by our WhatsApp group of food lovers in the UK: restaurants, cafés and street food.",
      url: "https://maps.app.goo.gl/RyagFgXMqPsjFhJN7",
      visible: true,
    },
    {
      id: "uk-turkish-supermarkets",
      emoji: "🛒",
      title: "UK Turkish Supermarkets",
      description:
        "84 Turkish supermarkets, food centres and greengrocers across the UK, all on one map.",
      url: "https://maps.app.goo.gl/4Mj8xaYNxqjCC5CN9",
      visible: true,
    },
    {
      id: "uk-baklava-tatli",
      emoji: "🍯",
      title: "UK Baklava & Dessert",
      description:
        "37 places for baklava, künefe and Turkish desserts across the UK.",
      url: "https://maps.app.goo.gl/2ds6exaBGefK3oBk6",
      visible: true,
    },
    {
      id: "uk-lahmacun-pide",
      emoji: "🥙",
      title: "UK Lahmacun & Pide",
      description:
        "14 hand-picked spots for proper stone-oven lahmacun and pide.",
      url: "https://maps.app.goo.gl/o8aZ6p7sxSj6UcdbA",
      visible: true,
    },
    {
      id: "uk-houses-gardens",
      emoji: "🏡",
      title: "UK Houses & Gardens",
      description:
        "122 stately homes, castles, parks and National Trust gardens across the UK, for weekend days out.",
      url: "https://maps.app.goo.gl/aryAd2bTEjGj6eKY7",
      visible: true,
    },
  ],
  kofi: {
    visible: true,
    url: "https://ko-fi.com/kipergil",
    label: "Buy me a coffee on Ko-fi",
    text: "These projects are built for free, in my spare time. If you would like to support them:",
  },
};

export interface PromoContent {
  projects: PromoProject[];
  kofi: PromoKofi | null;
}

/**
 * What the section shows, or null when it should be hidden: the section is switched off, or no
 * project and no Ko-fi card is left visible.
 */
export function promoContent(
  section: PromoSection = PROMO,
): PromoContent | null {
  if (!section.visible) return null;
  const projects = section.projects.filter((p) => p.visible);
  const kofi = section.kofi.visible ? section.kofi : null;
  if (projects.length === 0 && !kofi) return null;
  return { projects, kofi };
}
