/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // deep field green
        forest: { 50: '#EEF3EC', 100: '#DCE6D8', 200: '#B7CBB0', 500: '#3A6B43', 600: '#2C5A35', 700: '#22492A', 800: '#1A3A21', 900: '#14281B' },
        // fresh lime accent (inspired by young wheat)
        lime: { 50: '#F7FBEA', 100: '#EEF6D3', 200: '#E1F0B0', 300: '#D2E98A', 400: '#BEDD5E', 500: '#9FC13A' },
        // grade B amber
        wheat: { 50: '#FCF6E7', 100: '#F7E9C4', 200: '#EED38A', 400: '#E0B24E', 500: '#CC9A35', 600: '#A9782A', 700: '#7F5A1F' },
        cream: '#F3F5EC',
        ink: '#151A16',
      },
      fontFamily: {
        sans: ['Geist', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'monospace'],
      },
      letterSpacing: { tightest: '-0.045em' },
    },
  },
  plugins: [],
}
