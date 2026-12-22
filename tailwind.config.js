/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Parchment to charcoal, shared with the existing slate utilities.
        slate: Object.fromEntries([50,100,200,300,400,500,600,700,800,900,950].map(n=>[n,`rgb(var(--df-neutral-${n}) / <alpha-value>)`])),
        culinary: Object.fromEntries([50,100,200,300,400,500,600,700,800,900,950].map(n=>[n,`rgb(var(--df-accent-${n}) / <alpha-value>)`])),
        terracotta: { 500: '#d46f54', 600: '#9b3527' },
      },
      fontFamily: {
        sans: ['Diner Text', 'sans-serif'],
        display: ['Diner Editorial', 'serif'],
      },
    },
  },
  plugins: [],
};
