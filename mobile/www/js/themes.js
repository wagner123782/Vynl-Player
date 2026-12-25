// Temas adaptados do Vynl original (src/Support/themes.php e public/css/themes.css).
export const THEME_GROUPS = [
  {
    "name": "Clássicos",
    "themes": [
      {
        "key": "default",
        "label": "Padrão",
        "dark": false,
        "swatch": [
          "#f2efe7",
          "#1b1a17",
          "#858074"
        ],
        "fonts": ""
      },
      {
        "key": "y2000",
        "label": "Anos 2000",
        "dark": false,
        "swatch": [
          "#dceafb",
          "#2f74c0",
          "#6ab0f3"
        ],
        "fonts": ""
      },
      {
        "key": "cyberpunk",
        "label": "Cyberpunk",
        "dark": false,
        "swatch": [
          "#06050f",
          "#00f0ff",
          "#ff2bd6"
        ],
        "fonts": "Orbitron:wght@500;700;900&family=Share+Tech+Mono"
      }
    ]
  },
  {
    "name": "Temas prontos",
    "themes": [
      {
        "key": "midnight",
        "label": "Meia-noite",
        "dark": true,
        "swatch": [
          "#0b1020",
          "#5b8def",
          "#a78bfa"
        ],
        "fonts": "Playfair+Display:wght@500;600;700"
      },
      {
        "key": "forest",
        "label": "Floresta",
        "dark": false,
        "swatch": [
          "#eef5ec",
          "#3a8a4a",
          "#c9862b"
        ],
        "fonts": "Lora:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700"
      },
      {
        "key": "sunset",
        "label": "Pôr do sol",
        "dark": false,
        "swatch": [
          "#fff4ec",
          "#e0552b",
          "#d6336c"
        ],
        "fonts": "Poppins:wght@400;500;600;700&family=DM+Serif+Display"
      },
      {
        "key": "ocean",
        "label": "Oceano",
        "dark": false,
        "swatch": [
          "#e8f4f8",
          "#1f7a9c",
          "#2bb3a3"
        ],
        "fonts": "Nunito:wght@400;500;600;700&family=Merriweather:wght@400;500;600;700"
      },
      {
        "key": "sakura",
        "label": "Sakura",
        "dark": false,
        "swatch": [
          "#fff0f4",
          "#e05a7a",
          "#b06ad9"
        ],
        "fonts": "Quicksand:wght@400;500;600;700&family=Zen+Maru+Gothic:wght@400;500;700"
      },
      {
        "key": "monochrome",
        "label": "Monocromático",
        "dark": false,
        "swatch": [
          "#f5f5f5",
          "#111111",
          "#666666"
        ],
        "fonts": "IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;500;600;700"
      },
      {
        "key": "neon-noir",
        "label": "Neon Noir",
        "dark": true,
        "swatch": [
          "#050508",
          "#ff3d8e",
          "#8b5cf6"
        ],
        "fonts": "Space+Grotesk:wght@400;500;600;700&family=Syne:wght@500;600;700"
      },
      {
        "key": "coffee",
        "label": "Café",
        "dark": false,
        "swatch": [
          "#f3ece3",
          "#8a5a2b",
          "#b8860b"
        ],
        "fonts": "Fraunces:opsz,wght@9..144,400..700"
      },
      {
        "key": "matrix",
        "label": "Matrix",
        "dark": true,
        "swatch": [
          "#020604",
          "#00ff41",
          "#00cc33"
        ],
        "fonts": "JetBrains+Mono:wght@400;500;600;700"
      },
      {
        "key": "lavender",
        "label": "Lavanda",
        "dark": false,
        "swatch": [
          "#f3f0fb",
          "#7c5cd6",
          "#d65ca0"
        ],
        "fonts": "Outfit:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700"
      },
      {
        "key": "autumn",
        "label": "Outono",
        "dark": false,
        "swatch": [
          "#f7efe0",
          "#c86a1a",
          "#a83a2a"
        ],
        "fonts": "Crimson+Pro:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700"
      },
      {
        "key": "arctic",
        "label": "Ártico",
        "dark": false,
        "swatch": [
          "#eef2f6",
          "#3a7ab8",
          "#2a9a9a"
        ],
        "fonts": "Source+Sans+3:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600;700"
      },
      {
        "key": "dracula",
        "label": "Drácula",
        "dark": true,
        "swatch": [
          "#282a36",
          "#bd93f9",
          "#ff79c6"
        ],
        "fonts": "Fira+Sans:wght@400;500;600;700&family=Merriweather:wght@400;500;600;700"
      },
      {
        "key": "nord",
        "label": "Nord",
        "dark": true,
        "swatch": [
          "#2e3440",
          "#88c0d0",
          "#b48ead"
        ],
        "fonts": "Rubik:wght@400;500;600;700&family=Lora:wght@400;500;600;700"
      },
      {
        "key": "gruvbox",
        "label": "Gruvbox",
        "dark": true,
        "swatch": [
          "#282828",
          "#fabd2f",
          "#fe8019"
        ],
        "fonts": "IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;500;600;700"
      },
      {
        "key": "rose-pine",
        "label": "Rosé Pine",
        "dark": true,
        "swatch": [
          "#191724",
          "#ebbcba",
          "#9ccfd8"
        ],
        "fonts": "Jost:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700"
      },
      {
        "key": "solarized",
        "label": "Solarized",
        "dark": false,
        "swatch": [
          "#fdf6e3",
          "#268bd2",
          "#d33682"
        ],
        "fonts": "Source+Code+Pro:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600;700"
      },
      {
        "key": "vaporwave",
        "label": "Vaporwave",
        "dark": true,
        "swatch": [
          "#1a0a2e",
          "#ff6ec7",
          "#00e5ff"
        ],
        "fonts": "Poppins:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700"
      },
      {
        "key": "paper",
        "label": "Papel",
        "dark": false,
        "swatch": [
          "#f5f1e8",
          "#8a6a3a",
          "#a84a3a"
        ],
        "fonts": "Newsreader:opsz,wght@6..72,400..700"
      },
      {
        "key": "redline",
        "label": "Redline",
        "dark": true,
        "swatch": [
          "#0c0c0e",
          "#e02020",
          "#ff6a00"
        ],
        "fonts": "Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700"
      }
    ]
  }
];

export const THEMES = THEME_GROUPS.flatMap((group) => group.themes);

export function getTheme(key) {
  return THEMES.find((theme) => theme.key === key) || THEMES[0];
}
