/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{html,ts}",
  ],
  theme: {
    extend: {
      colors: {
        terracotta: '#D97706', // Rojo Terracota neutro / accesible
        slateblue: '#1E293B',  // Azul Pizarra
      },
    },
  },
  plugins: [],
}