/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Nunito', 'ui-rounded', 'system-ui', 'sans-serif'],
        hand: ['Caveat', 'Nunito', 'cursive'],
      },
      colors: {
        // Дизайн-токены Cloudo
        cloud: {
          accent: '#38BDF8', // sky-400 — основной акцент
          soft: '#E0F2FE', // sky-100 — мягкий фон акцентов
          deep: '#0284C7', // sky-600 — текст/границы акцента
          mist: '#F0F9FF', // sky-50 — едва заметные подложки
        },
        ink: {
          DEFAULT: '#1E293B', // основной текст
          muted: '#64748B', // вторичный текст
          faint: '#94A3B8', // подписи, неактивные иконки
        },
      },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(2, 132, 199, 0.18)',
        float: '0 12px 40px -10px rgba(2, 132, 199, 0.25), 0 2px 6px -2px rgba(15, 23, 42, 0.06)',
        button: '0 8px 20px -8px rgba(56, 189, 248, 0.7)',
      },
    },
  },
  plugins: [],
}
