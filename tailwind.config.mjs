import defaultTheme from "tailwindcss/defaultTheme";
import colors from "tailwindcss/colors";

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      // One accent and one grey scale for the whole site. Components use
      // `accent-*` for links, hovers and highlights; swapping the palette
      // here recolours the site. Callout types keep their own semantic
      // colours (note blue, tip emerald, warning amber).
      colors: {
        accent: colors.amber,
        neutral: colors.zinc,
        stone: colors.zinc,
      },
      fontFamily: {
        sans: ["IBM Plex Sans", ...defaultTheme.fontFamily.sans],
        mono: ["IBM Plex Mono", ...defaultTheme.fontFamily.mono],
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
