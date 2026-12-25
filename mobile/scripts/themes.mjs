import { writeFileSync } from 'node:fs';

const themes = [
  ['default', 'Padrão', 'Clássicos', [], ['#f2efe7', '#1b1a17', '#858074'], ''],
  ['y2000', 'Anos 2000', 'Clássicos', [], ['#dceafb', '#2f74c0', '#6ab0f3'], ''],
  ['cyberpunk', 'Cyberpunk', 'Clássicos', [], ['#06050f', '#00f0ff', '#ff2bd6'], 'Orbitron:wght@500;700;900&family=Share+Tech+Mono'],
  ['midnight', 'Meia-noite', 'Temas prontos', ['dark'], ['#0b1020', '#5b8def', '#a78bfa'], 'Playfair+Display:wght@500;600;700'],
  ['forest', 'Floresta', 'Temas prontos', [], ['#eef5ec', '#3a8a4a', '#c9862b'], 'Lora:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700'],
  ['sunset', 'Pôr do sol', 'Temas prontos', [], ['#fff4ec', '#e0552b', '#d6336c'], 'Poppins:wght@400;500;600;700&family=DM+Serif+Display'],
  ['ocean', 'Oceano', 'Temas prontos', [], ['#e8f4f8', '#1f7a9c', '#2bb3a3'], 'Nunito:wght@400;500;600;700&family=Merriweather:wght@400;500;600;700'],
  ['sakura', 'Sakura', 'Temas prontos', [], ['#fff0f4', '#e05a7a', '#b06ad9'], 'Quicksand:wght@400;500;600;700&family=Zen+Maru+Gothic:wght@400;500;700'],
  ['monochrome', 'Monocromático', 'Temas prontos', [], ['#f5f5f5', '#111111', '#666666'], 'IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;500;600;700'],
  ['neon-noir', 'Neon Noir', 'Temas prontos', ['dark'], ['#050508', '#ff3d8e', '#8b5cf6'], 'Space+Grotesk:wght@400;500;600;700&family=Syne:wght@500;600;700'],
  ['coffee', 'Café', 'Temas prontos', [], ['#f3ece3', '#8a5a2b', '#b8860b'], 'Fraunces:opsz,wght@9..144,400..700'],
  ['matrix', 'Matrix', 'Temas prontos', ['dark'], ['#020604', '#00ff41', '#00cc33'], 'JetBrains+Mono:wght@400;500;600;700'],
  ['lavender', 'Lavanda', 'Temas prontos', [], ['#f3f0fb', '#7c5cd6', '#d65ca0'], 'Outfit:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700'],
  ['autumn', 'Outono', 'Temas prontos', [], ['#f7efe0', '#c86a1a', '#a83a2a'], 'Crimson+Pro:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700'],
  ['arctic', 'Ártico', 'Temas prontos', [], ['#eef2f6', '#3a7ab8', '#2a9a9a'], 'Source+Sans+3:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600;700'],
  ['dracula', 'Drácula', 'Temas prontos', ['dark'], ['#282a36', '#bd93f9', '#ff79c6'], 'Fira+Sans:wght@400;500;600;700&family=Merriweather:wght@400;500;600;700'],
  ['nord', 'Nord', 'Temas prontos', ['dark'], ['#2e3440', '#88c0d0', '#b48ead'], 'Rubik:wght@400;500;600;700&family=Lora:wght@400;500;600;700'],
  ['gruvbox', 'Gruvbox', 'Temas prontos', ['dark'], ['#282828', '#fabd2f', '#fe8019'], 'IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;500;600;700'],
  ['rose-pine', 'Rosé Pine', 'Temas prontos', ['dark'], ['#191724', '#ebbcba', '#9ccfd8'], 'Jost:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700'],
  ['solarized', 'Solarized', 'Temas prontos', [], ['#fdf6e3', '#268bd2', '#d33682'], 'Source+Code+Pro:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600;700'],
  ['vaporwave', 'Vaporwave', 'Temas prontos', ['dark'], ['#1a0a2e', '#ff6ec7', '#00e5ff'], 'Poppins:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700'],
  ['paper', 'Papel', 'Temas prontos', [], ['#f5f1e8', '#8a6a3a', '#a84a3a'], 'Newsreader:opsz,wght@6..72,400..700'],
  ['redline', 'Redline', 'Temas prontos', ['dark'], ['#0c0c0e', '#e02020', '#ff6a00'], 'Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700'],
];

const groups = ['Clássicos', 'Temas prontos'].map((group) => ({
  name: group,
  themes: themes
    .filter((theme) => theme[2] === group)
    .map(([key, label, , flags, swatch, fonts]) => ({
      key,
      label,
      dark: flags.includes('dark'),
      swatch,
      fonts,
    })),
}));

const content = `// Temas adaptados do Vynl original (src/Support/themes.php e public/css/themes.css).
export const THEME_GROUPS = ${JSON.stringify(groups, null, 2)};

export const THEMES = THEME_GROUPS.flatMap((group) => group.themes);

export function getTheme(key) {
  return THEMES.find((theme) => theme.key === key) || THEMES[0];
}
`;
writeFileSync(new URL('../www/js/themes.js', import.meta.url), content);
console.log('themes.js gerado');
