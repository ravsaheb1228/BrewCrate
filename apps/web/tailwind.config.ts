/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        coffee: {
          50: '#fbf8f5',
          100: '#f5efe9',
          200: '#ebdccf',
          300: '#dec2ab',
          400: '#cfa485',
          500: '#c18965',
          600: '#b47454',
          700: '#965c44',
          800: '#7a4b3a',
          900: '#633e32',
          950: '#351f19',
        },
      },
    },
  },
  plugins: [],
};
