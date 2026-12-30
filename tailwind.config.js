/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{html,ts}"],
  theme: {
    extend: {
      colors: {
        safecycle: {
          bg: "#F8F9FA", // Fondo blanco roto
          primary: "#2C4E5F", // Azul pizarra (controles y navegación)
          accent: "#C84B31", // Rojo terracota (marca, acción y sangrado)
          text: "#1F2937", // Gris carbón (contraste WCAG AA)
          muted: "#CBD5E1", // Gris pizarra claro (tarjetas secundarias)
        },
      },
      fontFamily: {
        sans: ["Roboto", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
