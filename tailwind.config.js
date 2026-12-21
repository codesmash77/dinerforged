/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Chalk to plum-black, shared with the existing slate utilities.
        slate: {
          50: '#f8f4f7', 100: '#f0e9f0', 200: '#ded2e0', 300: '#c8b9cd',
          400: '#a595ae', 500: '#74647c', 600: '#5f5069', 700: '#483c54',
          800: '#332941', 900: '#22192c', 950: '#15101e',
        },
        culinary: {
          50: '#f6efff', 100: '#eee0ff', 200: '#e1cbff', 300: '#ccaffb',
          400: '#b99afc', 500: '#a984f2', 600: '#7647b4', 700: '#634294',
          800: '#503477', 900: '#3c265c', 950: '#251535',
        },
        terracotta: {
          500: '#cf5477', 600: '#a9355a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Diner Display', 'Arial Narrow', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
