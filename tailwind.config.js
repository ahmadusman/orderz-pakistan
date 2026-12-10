/** @type {import('tailwindcss').Config} */
// Vendor-dashboard tokens are NOT duplicated here: the `vd` colour group, the
// `vd` radius group and the .vd-* component classes (including the --vd-*
// custom properties) are all derived from src/lib/dashboardTheme.js — the
// single source of truth — via the require below and the vdTokens plugin.
// tests/dashboardTheme.test.js fails the build if a value drifts or gets
// hand-written here.
const animate = require("tailwindcss-animate");
const plugin = require("tailwindcss/plugin");
const {
  vdColorGroup,
  vdRadiusGroup,
  vdScopeComponents,
} = require('./src/lib/dashboardTheme');

// borderRadius is a FLAT scale in Tailwind (rounded-<key>), so the `vd` radius
// tokens are spread as `vd-card` / `vd-control` / … to produce the
// `rounded-vd-card` classes every dashboard component writes. Nesting them
// under `vd` would emit nothing.
const vdRadiusFlat = Object.fromEntries(
  Object.entries(vdRadiusGroup).map(([key, value]) => [`vd-${key}`, value])
);

const vdTokens = plugin(({ addComponents }) => {
  addComponents(vdScopeComponents);
});

module.exports = {
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
    safelist: ['w-10','h-10','w-12','h-12','w-14','h-14','w-16','h-16','w-20','h-20'],
  theme: {
  	extend: {
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)',
  			...vdRadiusFlat
  		},
  		colors: {
  			vd: vdColorGroup,
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			sidebar: {
  				DEFAULT: 'hsl(var(--sidebar-background))',
  				foreground: 'hsl(var(--sidebar-foreground))',
  				primary: 'hsl(var(--sidebar-primary))',
  				'primary-foreground': 'hsl(var(--sidebar-primary-foreground))',
  				accent: 'hsl(var(--sidebar-accent))',
  				'accent-foreground': 'hsl(var(--sidebar-accent-foreground))',
  				border: 'hsl(var(--sidebar-border))',
  				ring: 'hsl(var(--sidebar-ring))'
  			}
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			},
  			'marquee': {
  				'0%': {
  					transform: 'translateX(0)'
  				},
  				'100%': {
  					transform: 'translateX(-50%)'
  				}
  			}
  			},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out',
  			'marquee': 'marquee 30s linear infinite'
  		}
  	}
  },
  plugins: [animate, vdTokens],
}
