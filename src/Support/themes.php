<?php
declare(strict_types=1);

if (!function_exists('vynl_theme_groups')) {
    /**
     * Temas disponíveis, agrupados para o seletor da interface.
     *
     * "fonts" contém a consulta de famílias do Google Fonts específica do tema
     * (vazio quando o tema usa apenas fontes do sistema ou a fonte base Inter).
     *
     * @return array<string, array<string, array{label: string, fonts: string}>>
     */
    function vynl_theme_groups(): array
    {
        return [
            'Clássicos' => [
                'default' => ['label' => 'Padrão', 'fonts' => ''],
                'y2000' => ['label' => 'Anos 2000', 'fonts' => ''],
                'cyberpunk' => [
                    'label' => 'Cyberpunk',
                    'fonts' => 'Orbitron:wght@500;700;900&family=Share+Tech+Mono',
                ],
            ],
            'Temas prontos' => [
                'midnight' => [
                    'label' => 'Meia-noite',
                    'fonts' => 'Playfair+Display:wght@500;600;700',
                ],
                'forest' => [
                    'label' => 'Floresta',
                    'fonts' => 'Lora:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700',
                ],
                'sunset' => [
                    'label' => 'Pôr do sol',
                    'fonts' => 'Poppins:wght@400;500;600;700&family=DM+Serif+Display',
                ],
                'ocean' => [
                    'label' => 'Oceano',
                    'fonts' => 'Nunito:wght@400;500;600;700&family=Merriweather:wght@400;500;600;700',
                ],
                'sakura' => [
                    'label' => 'Sakura',
                    'fonts' => 'Quicksand:wght@400;500;600;700&family=Zen+Maru+Gothic:wght@400;500;700',
                ],
                'monochrome' => [
                    'label' => 'Monocromático',
                    'fonts' => 'IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;500;600;700',
                ],
                'neon-noir' => [
                    'label' => 'Neon Noir',
                    'fonts' => 'Space+Grotesk:wght@400;500;600;700&family=Syne:wght@500;600;700',
                ],
                'coffee' => [
                    'label' => 'Café',
                    'fonts' => 'Fraunces:opsz,wght@9..144,400..700',
                ],
                'matrix' => [
                    'label' => 'Matrix',
                    'fonts' => 'JetBrains+Mono:wght@400;500;600;700',
                ],
                'lavender' => [
                    'label' => 'Lavanda',
                    'fonts' => 'Outfit:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700',
                ],
                'autumn' => [
                    'label' => 'Outono',
                    'fonts' => 'Crimson+Pro:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700',
                ],
                'arctic' => [
                    'label' => 'Ártico',
                    'fonts' => 'Source+Sans+3:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600;700',
                ],
                'dracula' => [
                    'label' => 'Drácula',
                    'fonts' => 'Fira+Sans:wght@400;500;600;700&family=Merriweather:wght@400;500;600;700',
                ],
                'nord' => [
                    'label' => 'Nord',
                    'fonts' => 'Rubik:wght@400;500;600;700&family=Lora:wght@400;500;600;700',
                ],
                'gruvbox' => [
                    'label' => 'Gruvbox',
                    'fonts' => 'IBM+Plex+Mono:wght@400;500;600;700&family=IBM+Plex+Serif:wght@400;500;600;700',
                ],
                'rose-pine' => [
                    'label' => 'Rosé Pine',
                    'fonts' => 'Jost:wght@400;500;600;700&family=Cormorant+Garamond:wght@400;500;600;700',
                ],
                'solarized' => [
                    'label' => 'Solarized',
                    'fonts' => 'Source+Code+Pro:wght@400;500;600;700&family=Source+Serif+4:wght@400;500;600;700',
                ],
                'vaporwave' => [
                    'label' => 'Vaporwave',
                    'fonts' => 'Poppins:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700',
                ],
                'paper' => [
                    'label' => 'Papel',
                    'fonts' => 'Newsreader:opsz,wght@6..72,400..700',
                ],
                'redline' => [
                    'label' => 'Redline',
                    'fonts' => 'Barlow:wght@400;500;600;700&family=Barlow+Condensed:wght@500;600;700',
                ],
            ],
        ];
    }
}

if (!function_exists('vynl_themes')) {
    /** @return array<string, array{label: string, fonts: string}> */
    function vynl_themes(): array
    {
        $themes = [];
        foreach (vynl_theme_groups() as $group) {
            $themes += $group;
        }

        return $themes;
    }
}

if (!function_exists('vynl_theme_keys')) {
    /** @return list<string> */
    function vynl_theme_keys(): array
    {
        return array_keys(vynl_themes());
    }
}

if (!function_exists('vynl_valid_theme')) {
    function vynl_valid_theme(string $theme): string
    {
        return in_array($theme, vynl_theme_keys(), true) ? $theme : 'default';
    }
}

if (!function_exists('vynl_theme_swatches')) {
    /** @return array<string, array{0: string, 1: string, 2: string}> */
    function vynl_theme_swatches(): array
    {
        return [
            'default' => ['#f2efe7', '#1b1a17', '#858074'],
            'y2000' => ['#dceafb', '#2f74c0', '#6ab0f3'],
            'cyberpunk' => ['#06050f', '#00f0ff', '#ff2bd6'],
            'midnight' => ['#0b1020', '#5b8def', '#a78bfa'],
            'forest' => ['#eef5ec', '#3a8a4a', '#c9862b'],
            'sunset' => ['#fff4ec', '#e0552b', '#d6336c'],
            'ocean' => ['#e8f4f8', '#1f7a9c', '#2bb3a3'],
            'sakura' => ['#fff0f4', '#e05a7a', '#b06ad9'],
            'monochrome' => ['#f5f5f5', '#111111', '#666666'],
            'neon-noir' => ['#050508', '#ff3d8e', '#8b5cf6'],
            'coffee' => ['#f3ece3', '#8a5a2b', '#b8860b'],
            'matrix' => ['#020604', '#00ff41', '#00cc33'],
            'lavender' => ['#f3f0fb', '#7c5cd6', '#d65ca0'],
            'autumn' => ['#f7efe0', '#c86a1a', '#a83a2a'],
            'arctic' => ['#eef2f6', '#3a7ab8', '#2a9a9a'],
            'dracula' => ['#282a36', '#bd93f9', '#ff79c6'],
            'nord' => ['#2e3440', '#88c0d0', '#b48ead'],
            'gruvbox' => ['#282828', '#fabd2f', '#fe8019'],
            'rose-pine' => ['#191724', '#ebbcba', '#9ccfd8'],
            'solarized' => ['#fdf6e3', '#268bd2', '#d33682'],
            'vaporwave' => ['#1a0a2e', '#ff6ec7', '#00e5ff'],
            'paper' => ['#f5f1e8', '#8a6a3a', '#a84a3a'],
            'redline' => ['#0c0c0e', '#e02020', '#ff6a00'],
        ];
    }
}

if (!function_exists('vynl_theme_swatch')) {
    /** @return array{0: string, 1: string, 2: string} */
    function vynl_theme_swatch(string $key): array
    {
        $swatches = vynl_theme_swatches();
        return $swatches[$key] ?? $swatches['default'];
    }
}

if (!function_exists('vynl_appearance')) {
    /**
     * Resolve tema e fundo personalizado a partir das configurações salvas.
     *
     * @param array<string, string> $settings
     * @return array{theme: string, background_url: string, veil: int}
     */
    function vynl_appearance(array $settings): array
    {
        $theme = vynl_valid_theme((string) ($settings['theme'] ?? 'default'));

        $background = ltrim((string) ($settings['background'] ?? ''), '/');
        $backgroundUrl = '';
        if ($background !== '' && str_starts_with($background, 'backgrounds/')) {
            $abs = dirname(__DIR__, 2) . '/public/' . $background;
            if (is_file($abs)) {
                $backgroundUrl = '/' . $background;
            }
        }

        $veil = max(0, min(90, (int) ($settings['background_veil'] ?? 55)));

        return ['theme' => $theme, 'background_url' => $backgroundUrl, 'veil' => $veil];
    }
}
