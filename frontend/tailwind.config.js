import forms from '@tailwindcss/forms';
import containerQueries from '@tailwindcss/container-queries';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './public/pages/**/*.html',
  ],
  theme: {
    extend: {
      colors: {
        primary: '#d4a373',
        'primary-dark': '#b5835a',
        'primary-light': '#f2c8a0',
        'background-light': '#f5f8f8',
        'background-dark': '#102222',
        'neutral-dark': '#1a2e2e',
        'neutral-light': '#283939',
        darkBg: '#0f172a',
        darkCard: '#1e293b',
        'bg-deep': '#0a0c10',
        'bg-surface': '#111317',
        'bg-elevated': '#1a1d24',
        'border-subtle': 'rgba(255,255,255,0.06)',
        'border-medium': 'rgba(255,255,255,0.1)',
        'text-primary': '#f5f0e8',
        'text-secondary': '#a0a3ab',
        'text-muted': '#6c6f78',
      },
      fontFamily: {
        display: ['EB Garamond', 'Noto Sans SC', 'serif'],
        serif: ['EB Garamond', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        custom: '8px',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(circle at top right, rgba(212,163,115,0.08), transparent 70%)',
      },
    },
  },
  plugins: [forms, containerQueries],
};
