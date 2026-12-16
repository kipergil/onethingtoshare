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
  title: "Kendi projelerimiz",
  intro: "Oburpedia dışında Türk topluluğu için yaptığım birkaç proje.",
  projects: [
    {
      id: "turkish-events-uk",
      emoji: "🎉",
      title: "Türk Etkinlikleri UK",
      description:
        "İngiltere'deki Türk etkinliklerini tek bir yerde topluyorum.",
      url: "https://github.com/kipergil/turkish-events-uk",
      visible: true,
    },
    {
      id: "turkish-health-network-uk",
      emoji: "🩺",
      title: "Türk Sağlık Ağı UK",
      description:
        "İngiltere'de yaşayan Türklerin sağlık konularında birbirine yardımcı olduğu bir ağ.",
      url: "https://github.com/kipergil/turkish-health-network-uk",
      visible: true,
    },
    {
      id: "michelin-guide-turkiye-2027",
      emoji: "⭐",
      title: "Michelin Rehberi Türkiye 2027",
      description: "Türkiye'deki Michelin restoranları için 2027 rehberi.",
      url: "https://github.com/kipergil/michelin-guide-turkiye-2027",
      visible: true,
    },
    {
      id: "london-tourist-guide",
      emoji: "🗺️",
      title: "Londra Rehberi",
      description: "Londra'da gezilecek yerler için kısa bir rehber.",
      url: "https://github.com/kipergil/london-tourist-guide",
      visible: true,
    },
    {
      id: "snapsteal",
      emoji: "📸",
      title: "SnapSteal",
      description:
        "Kıyafet fotoğrafını çek, her parçayı etiketlesin: en yakın eşleşme, daha ucuz benzerleri ve ikinci el bulgular, İngiltere ve Türkiye'deki mağazalardan.",
      url: "https://snapsteal.xyz",
      visible: true,
    },
    {
      id: "oburlar-favori-mekanlar",
      emoji: "🍽️",
      title: "Oburların Favori Mekanları",
      description:
        "UK'de yaşayan oburların önerdiği 535 mekan: restoran, kafe ve sokak lezzetleri.",
      url: "https://maps.app.goo.gl/RyagFgXMqPsjFhJN7",
      visible: true,
    },
    {
      id: "uk-turkish-supermarkets",
      emoji: "🛒",
      title: "UK Türk Marketleri",
      description:
        "İngiltere genelinde 84 Türk marketi, gıda merkezi ve manav, tek haritada.",
      url: "https://maps.app.goo.gl/4Mj8xaYNxqjCC5CN9",
      visible: true,
    },
    {
      id: "uk-baklava-tatli",
      emoji: "🍯",
      title: "UK Baklava ve Tatlı",
      description:
        "Baklava, künefe ve Türk tatlıları için İngiltere genelinde 37 yer.",
      url: "https://maps.app.goo.gl/2ds6exaBGefK3oBk6",
      visible: true,
    },
    {
      id: "uk-lahmacun-pide",
      emoji: "🥙",
      title: "UK Lahmacun ve Pide",
      description: "Taş fırında gerçek lahmacun ve pide için seçilmiş 14 yer.",
      url: "https://maps.app.goo.gl/o8aZ6p7sxSj6UcdbA",
      visible: true,
    },
    {
      id: "uk-houses-gardens",
      emoji: "🏡",
      title: "UK Konaklar ve Bahçeler",
      description:
        "Hafta sonu gezileri için İngiltere genelinde 122 konak, kale, park ve National Trust bahçesi.",
      url: "https://maps.app.goo.gl/aryAd2bTEjGj6eKY7",
      visible: true,
    },
  ],
  kofi: {
    visible: true,
    url: "https://ko-fi.com/kipergil",
    label: "Ko-fi'de bir kahve ısmarla",
    text: "Bu projeler gönüllülük ruhuyla yapılıyor. Destek olmak istersen:",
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
