/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        jal: {
          deep: '#123B63',
          ocean: '#1677B8',
          aqua: '#31B7CE',
          ice: '#F4F8FB',
          surface: '#FFFFFF',
          navy: '#183047',
          slate: '#66788A',
          border: '#DCE6F0',
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Noto Sans Tamil"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(18, 59, 99, 0.05), 0 4px 12px rgba(18, 59, 99, 0.04)',
        elevated: '0 6px 24px rgba(18, 59, 99, 0.10)',
      },
    },
  },
  plugins: [],
};
