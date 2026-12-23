<?php
declare(strict_types=1);

if (!function_exists('vynl_float_characters')) {
    /** @return list<string> */
    function vynl_float_characters(): array
    {
        return [
            '✨',
            '🎵',
            '💿',
            '⭐',
            '🎧',
            '👾',
            '🤖',
            '🐸',
            '🐱',
            '🦊',
            '🐼',
            '👻',
            '🌸',
            '🦋',
            '🌙',
            '🍀',
        ];
    }
}

if (!function_exists('vynl_float_max_gifs')) {
    function vynl_float_max_gifs(): int
    {
        return 12;
    }
}

if (!function_exists('vynl_float_settings')) {
    /**
     * Resolve os flutuantes escolhidos nas configurações.
     *
     * @param array<string, string> $settings
     * @return array{
     *     enabled: bool,
     *     chars: list<string>,
     *     gifs: list<string>,
     *     count: int,
     *     speed: string,
     *     duration: float,
     *     items: list<array{type: string, value: string}>
     * }
     */
    function vynl_float_settings(array $settings): array
    {
        $allowedChars = vynl_float_characters();
        $chars = [];
        $decodedChars = json_decode((string) ($settings['float_chars'] ?? '[]'), true);
        if (is_array($decodedChars)) {
            foreach ($decodedChars as $char) {
                if (is_string($char) && in_array($char, $allowedChars, true) && !in_array($char, $chars, true)) {
                    $chars[] = $char;
                }
            }
        }

        $gifs = [];
        $decodedGifs = json_decode((string) ($settings['float_gifs'] ?? '[]'), true);
        if (is_array($decodedGifs)) {
            foreach ($decodedGifs as $gif) {
                $gif = ltrim((string) $gif, '/');
                if (!str_starts_with($gif, 'floats/')) {
                    continue;
                }
                $abs = dirname(__DIR__, 2) . '/public/' . $gif;
                if (is_file($abs) && !in_array($gif, $gifs, true)) {
                    $gifs[] = $gif;
                }
            }
        }

        $enabled = (string) ($settings['float_enabled'] ?? '0') === '1';
        $count = max(3, min(24, (int) ($settings['float_count'] ?? 10)));
        $speed = (string) ($settings['float_speed'] ?? 'normal');
        if (!in_array($speed, ['slow', 'normal', 'fast'], true)) {
            $speed = 'normal';
        }
        $durations = ['slow' => 22.0, 'normal' => 14.0, 'fast' => 8.5];

        $items = [];
        foreach ($chars as $char) {
            $items[] = ['type' => 'emoji', 'value' => $char];
        }
        foreach ($gifs as $gif) {
            $items[] = ['type' => 'image', 'value' => '/' . $gif];
        }

        return [
            'enabled' => $enabled,
            'chars' => $chars,
            'gifs' => $gifs,
            'count' => $count,
            'speed' => $speed,
            'duration' => $durations[$speed],
            'items' => $items,
        ];
    }
}
