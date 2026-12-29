/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FDFBF9',
          100: '#FAF6F1',
          200: '#F3ECE4',
          300: '#E8DDD1',
        },
        charcoal: {
          900: '#1E191B',
          800: '#2A2326',
          700: '#3D3438',
          600: '#584C52',
          500: '#76686F',
          400: '#9A8C93',
        },
        blush: {
          100: '#FDECEF',
          200: '#FAD7DE',
          300: '#F4B6C2',
          400: '#E88FA1',
          500: '#D46B82',
        },
        lavender: {
          100: '#F3EFFD',
          200: '#E4DCFA',
          300: '#C9B8F5',
          400: '#A58DE8',
          500: '#7F63D4',
        },
        peach: {
          100: '#FEF1E9',
          200: '#FCE0CE',
          300: '#F9C5A7',
          400: '#EE9E73',
        },
        studio: {
          purple: '#6B52B8',
          rose: '#C95A75',
          sage: '#8FA89B',
        },
      },
      fontFamily: {
        display: ['"Fraunces"', '"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        soft: '0 10px 35px -10px rgba(42, 35, 38, 0.09)',
        card: '0 20px 50px -20px rgba(42, 35, 38, 0.13)',
        strip: '0 24px 60px -18px rgba(42, 35, 38, 0.18)',
        glow: '0 12px 30px -8px rgba(201, 90, 117, 0.28)',
      },
      borderRadius: {
        '2xl': '1.25rem',
        '3xl': '1.75rem',
        '4xl': '2.25rem',
      },
    },
  },
  plugins: [],
};
