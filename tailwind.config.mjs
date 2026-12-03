import defaultTheme from "tailwindcss/defaultTheme";
import colors from "tailwindcss/colors";

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      // One accent and one grey scale for the whole site. Components were
      // written against `sky` and `neutral`; remapping those two names here
      // moves every existing link, hover, border and card onto the same
      // palette without touching each component.
      colors: {
        sky: colors.amber,
        teal: colors.amber,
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
