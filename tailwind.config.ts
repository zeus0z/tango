import type { Config } from 'tailwindcss'
import animate from 'tailwindcss-animate'

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    // Mobile-first: default styles target ≤390px; md: targets desktop
    screens: {
      // Short-viewport breakpoint: relax compact quiz layouts on tall screens
      tall: { raw: '(min-height: 760px)' },
      md: '768px',
      lg: '1024px',
      xl: '1280px',
    },
    extend: {
      colors: {
        // Brand / action tokens
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
          border: 'hsl(var(--success-border))',
        },
        danger: {
          DEFAULT: 'hsl(var(--danger))',
          foreground: 'hsl(var(--danger-foreground))',
          border: 'hsl(var(--danger-border))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        'card-bg': {
          DEFAULT: 'hsl(var(--card-bg))',
          foreground: 'hsl(var(--card-bg-foreground))',
        },
        // shadcn/ui semantic tokens (required for its components)
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        'border-strong': 'hsl(var(--border-strong))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        // Progress stages and post-answer rating chips (per-theme tokens)
        'status-unseen': {
          DEFAULT: 'hsl(var(--status-unseen))',
          foreground: 'hsl(var(--status-unseen-foreground))',
        },
        'status-learning': {
          DEFAULT: 'hsl(var(--status-learning))',
          foreground: 'hsl(var(--status-learning-foreground))',
        },
        'status-reviewing': {
          DEFAULT: 'hsl(var(--status-reviewing))',
          foreground: 'hsl(var(--status-reviewing-foreground))',
        },
        'status-mastered': {
          DEFAULT: 'hsl(var(--status-mastered))',
          foreground: 'hsl(var(--status-mastered-foreground))',
        },
        'rating-hard': {
          DEFAULT: 'hsl(var(--rating-hard))',
          foreground: 'hsl(var(--rating-hard-foreground))',
        },
        'rating-good': {
          DEFAULT: 'hsl(var(--rating-good))',
          foreground: 'hsl(var(--rating-good-foreground))',
        },
        'rating-easy': {
          DEFAULT: 'hsl(var(--rating-easy))',
          foreground: 'hsl(var(--rating-easy-foreground))',
        },
        // Home cards, milestone banner, score text, study heatmap (per-theme tokens)
        'cta-learn': {
          DEFAULT: 'hsl(var(--cta-learn))',
          border: 'hsl(var(--cta-learn-border))',
          foreground: 'hsl(var(--cta-learn-foreground))',
          tip: 'hsl(var(--cta-learn-tip))',
        },
        'cta-review': {
          DEFAULT: 'hsl(var(--cta-review))',
          border: 'hsl(var(--cta-review-border))',
          foreground: 'hsl(var(--cta-review-foreground))',
        },
        'cta-infinite': {
          DEFAULT: 'hsl(var(--cta-infinite))',
          border: 'hsl(var(--cta-infinite-border))',
          foreground: 'hsl(var(--cta-infinite-foreground))',
        },
        milestone: {
          DEFAULT: 'hsl(var(--milestone))',
          border: 'hsl(var(--milestone-border))',
          foreground: 'hsl(var(--milestone-foreground))',
          hint: 'hsl(var(--milestone-hint))',
        },
        tone: {
          good: 'hsl(var(--tone-good))',
          mid: 'hsl(var(--tone-mid))',
          bad: 'hsl(var(--tone-bad))',
        },
        heat: {
          '0': 'hsl(var(--heat-0))',
          '1': 'hsl(var(--heat-1))',
          '2': 'hsl(var(--heat-2))',
          '3': 'hsl(var(--heat-3))',
          '4': 'hsl(var(--heat-4))',
        },
        // Chart colours (shadcn expects these)
        chart: {
          '1': 'hsl(var(--chart-1))',
          '2': 'hsl(var(--chart-2))',
          '3': 'hsl(var(--chart-3))',
          '4': 'hsl(var(--chart-4))',
          '5': 'hsl(var(--chart-5))',
        },
      },
      backgroundImage: {
        // Brand gradient (flat primary on every theme except Vibrante).
        'brand-gradient':
          'linear-gradient(90deg, hsl(var(--brand-gradient-from)), hsl(var(--brand-gradient-via)), hsl(var(--brand-gradient-to)))',
        // Same gradient under a black scrim, for buttons carrying white text.
        'brand-gradient-cta':
          'linear-gradient(hsl(0 0% 0% / var(--brand-gradient-scrim)), hsl(0 0% 0% / var(--brand-gradient-scrim))), linear-gradient(90deg, hsl(var(--brand-gradient-from)), hsl(var(--brand-gradient-via)), hsl(var(--brand-gradient-to)))',
      },
      fontFamily: {
        // CJK-first stack for Japanese characters
        ja: [
          'Hiragino Sans',
          'Yu Gothic',
          'Meiryo',
          'sans-serif',
        ],
        sans: [
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
      },
      // Session-end celebrations (see docs/UI.md "Session-end celebrations").
      // Colours come from theme tokens; per-tile targets via --pop-bg / --pop-fg.
      keyframes: {
        'tile-pop': {
          '0%': {
            transform: 'scale(1)',
            backgroundColor: 'hsl(var(--status-unseen))',
            color: 'hsl(var(--status-unseen-foreground))',
            boxShadow: '0 0 0 0 hsl(var(--brand-gradient-via) / 0)',
          },
          '14%': {
            transform: 'scale(.84)',
            backgroundColor: 'hsl(var(--status-unseen))',
            color: 'hsl(var(--status-unseen-foreground))',
            animationTimingFunction: 'cubic-bezier(.2,.9,.25,1.2)',
          },
          '50%': {
            transform: 'scale(1.45)',
            backgroundColor: 'var(--pop-bg)',
            color: 'var(--pop-fg)',
            boxShadow: '0 0 20px 6px hsl(var(--brand-gradient-via) / .65)',
            animationTimingFunction: 'ease-in-out',
          },
          '75%': {
            transform: 'scale(.94)',
            backgroundColor: 'var(--pop-bg)',
            color: 'var(--pop-fg)',
          },
          '100%': {
            transform: 'scale(1)',
            backgroundColor: 'var(--pop-bg)',
            color: 'var(--pop-fg)',
            boxShadow: '0 0 0 0 hsl(var(--brand-gradient-via) / 0)',
          },
        },
        'tile-pulse': {
          '0%, 100%': { transform: 'scale(1)' },
          '40%': { transform: 'scale(1.12)' },
        },
        'stamp-fall': {
          '0%': { transform: 'scale(2.7) rotate(-20deg)', opacity: '0' },
          '40%': { transform: 'scale(2) rotate(-16deg)', opacity: '.6' },
          '100%': { transform: 'scale(1) rotate(-7deg)', opacity: '1' },
        },
        'stamp-squash': {
          '0%, 100%': { transform: 'scale(1)' },
          '25%': { transform: 'scale(1.07,.92)' },
          '60%': { transform: 'scale(.98,1.02)' },
        },
        'screen-shake': {
          '0%, 100%': { transform: 'translate(0,0)' },
          '15%': { transform: 'translate(-5px,4px)' },
          '35%': { transform: 'translate(4px,-5px)' },
          '55%': { transform: 'translate(-3px,2px)' },
          '78%': { transform: 'translate(2px,-1px)' },
        },
      },
      animation: {
        'tile-pop': 'tile-pop 520ms linear both',
        'tile-pulse': 'tile-pulse 320ms ease-out',
        'stamp-fall': 'stamp-fall 200ms cubic-bezier(.55,0,1,.7) forwards',
        'stamp-squash': 'stamp-squash 320ms ease-out',
        'screen-shake': 'screen-shake 300ms ease-out',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      // Safe-area inset spacing utilities
      padding: {
        'safe-top': 'env(safe-area-inset-top)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
        'safe-left': 'env(safe-area-inset-left)',
        'safe-right': 'env(safe-area-inset-right)',
      },
      margin: {
        'safe-top': 'env(safe-area-inset-top)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
        'safe-left': 'env(safe-area-inset-left)',
        'safe-right': 'env(safe-area-inset-right)',
      },
    },
  },
  plugins: [animate],
} satisfies Config
