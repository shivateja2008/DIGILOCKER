/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        darkBg: '#04060d',
        darkCard: '#0a1124',
        darkCardHover: '#0e1834',
        darkBorder: '#162244',
        lightBg: '#f3f6ff',
        lightCard: '#ffffff',
        lightBorder: '#e2e8f0',
        brandBlue: '#2f6bff',
        brandBlueHover: '#1f5cff',
        brandWarning: '#f59e0b',
        brandSuccess: '#10b981',
        brandDanger: '#ef4444',
      }
    },
  },
  plugins: [],
}
