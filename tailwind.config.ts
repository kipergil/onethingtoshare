import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/** Every colour token holds bare HSL channels; the alpha is composed here, so bg-primary/10 works. */
const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;

export default {
  darkMode: ["class"],
  content: ["./client/index.html", "./client/src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1.25rem", screens: { "2xl": "1120px" } },
    // One named z-index scale (defined in index.css). Numeric keys route through it too,
    // so shadcn's z-50 lands on the modal layer rather than an arbitrary number.
    zIndex: {
      auto: "auto",
      0: "0",
      base: "var(--z-base)",
      raised: "var(--z-raised)",
      sticky: "var(--z-sticky)",
      dropdown: "var(--z-dropdown)",
      overlay: "var(--z-overlay)",
      modal: "var(--z-modal)",
      toast: "var(--z-toast)",
      10: "var(--z-raised)",
      20: "var(--z-sticky)",
      30: "var(--z-dropdown)",
      40: "var(--z-overlay)",
      50: "var(--z-modal)",
    },
    extend: {
      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        paper: token("paper"),
        primary: { DEFAULT: token("primary"), foreground: token("primary-foreground") },
        secondary: { DEFAULT: token("secondary"), foreground: token("secondary-foreground") },
        muted: { DEFAULT: token("muted"), foreground: token("muted-foreground") },
        accent: { DEFAULT: token("accent"), foreground: token("accent-foreground") },
        destructive: { DEFAULT: token("destructive"), foreground: token("destructive-foreground") },
        card: { DEFAULT: token("card"), foreground: token("card-foreground") },
        popover: { DEFAULT: token("popover"), foreground: token("popover-foreground") },
        kind: {
          movie: token("kind-movie"),
          series: token("kind-series"),
          book: token("kind-book"),
          music: token("kind-music"),
          podcast: token("kind-podcast"),
          place: token("kind-place"),
          service: token("kind-service"),
          grocery: token("kind-grocery"),
          clothing: token("kind-clothing"),
          recipe: token("kind-recipe"),
          electronics: token("kind-electronics"),
          ink: token("kind-ink"),
        },
      },
      fontFamily: {
        display: ['"Newsreader Variable"', "Georgia", "serif"],
        sans: ['"Montserrat Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 4px)", sm: "calc(var(--radius) - 8px)", xl: "calc(var(--radius) + 6px)" },
      transitionTimingFunction: { DEFAULT: "var(--ease)", out: "var(--ease)" },
      transitionDuration: { DEFAULT: "var(--duration)" },
      letterSpacing: { label: "0.18em" },
      keyframes: {
        "collapsible-down": { from: { height: "0" }, to: { height: "var(--radix-collapsible-content-height)" } },
        "collapsible-up": { from: { height: "var(--radix-collapsible-content-height)" }, to: { height: "0" } },
      },
      animation: {
        "collapsible-down": "collapsible-down var(--duration) var(--ease)",
        "collapsible-up": "collapsible-up var(--duration) var(--ease)",
      },
    },
  },
  plugins: [animate],
} satisfies Config;
