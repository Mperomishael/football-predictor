import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background:   'var(--bg-base)',
        surface:      'var(--bg-surface)',
        elevated:     'var(--bg-elevated)',
        card:         'var(--bg-card)',
        accent:       'var(--accent)',
        'accent-bright': 'var(--accent-bright)',
        success:      'var(--green)',
        warning:      'var(--amber)',
        danger:       'var(--red)',
        purple:       'var(--purple)',
        cyan:         'var(--cyan)',
        muted:        'var(--text-muted)',
        dim:          'var(--text-dim)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        DEFAULT: 'var(--radius)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease forwards',
        'slide-left': 'slideInLeft 0.4s ease forwards',
        'pulse-glow': 'pulse-glow 2s ease infinite',
      },
    },
  },
  plugins: [],
};

export default config;
