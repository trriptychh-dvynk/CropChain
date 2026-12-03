/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: { 50: '#EEF4F0', 100: '#D5E5DA', 200: '#A9CBB4', 500: '#2F6B4F', 600: '#245A41', 700: '#1C4A35', 800: '#163A2A', 900: '#0F2A1E' },
        wheat: { 50: '#FBF5E6', 100: '#F5E7C2', 200: '#EBD08A', 400: '#DDB04F', 500: '#C9963A', 600: '#A9782A', 700: '#7F5A1F' },
        cream: '#FAF7F0',
        ink: '#1E211C',
        earth: '#6B5B45',
      },
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
}
