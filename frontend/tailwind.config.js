/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        jal: {
          bg: '#EAF4FC',
          ice: '#EAF4FC',
          secondary: '#E1EFFA',
          card: '#F3F8FD',
          surface: '#F3F8FD',
          sidebar: '#DCEBFA',
          nav: '#E7F1FB',
          primary: '#2476B9',
          ocean: '#2476B9',
          deep: '#164A75',
          aqua: '#48B9D5',
          border: '#C8DDED',
          navy: '#18344D',
          slate: '#58748C',
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Noto Sans Tamil"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(22, 74, 117, 0.06)',
        elevated: '0 4px 16px rgba(22, 74, 117, 0.12)',
      },
    },
  },
  plugins: [],
};
