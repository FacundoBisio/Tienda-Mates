export default {
  // hover: sólo con mouse/trackpad; en touch no queda "pegado" tras el tap
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-dm-serif)", "Georgia", "serif"],
        sans:  ["var(--font-dm-sans)", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          DEFAULT: "#4C674A",
          light:   "#7F997C",
          dark:    "#3C503A",
          contrast:"#1B241A",
          night:   "#24331F",   // sidebar admin
          mist:    "#C9D6C7",   // texto sobre night (8.9:1)
          wash:    "#E8F2E6",   // fondo de estados positivos
        },
        cream: {
          DEFAULT: "#FAFAF8",
          100:     "#F5F0EA",
          200:     "#EDE7DD",
        },
        ink:   "#1C1C1C",
        line:  "#E8E3DC",
        muted: "#6B6A62",       // texto secundario: 4.8:1 sobre cream-100, 5.4:1 sobre blanco
        danger:  { DEFAULT: "#B42318", wash: "#FDECEA" },
        warning: { DEFAULT: "#8A5A00", wash: "#FFF4DB" },
        success: { DEFAULT: "#2F6B2C", wash: "#E8F2E6" },
      },
      transitionDuration: {
        400: "400ms",
      },
    },
  },
  plugins: [],
};
