<?php
declare(strict_types=1);

use Wagner\ProjetoC\Services\Youtube;

if (!function_exists('ytm_thumb')) {
    /** Miniatura 16:9 limpa do vídeo (mqdefault) ou outra qualidade do YouTube. */
    function ytm_thumb(string $videoId, string $quality = 'mqdefault'): string
    {
        return 'https://i.ytimg.com/vi/' . rawurlencode($videoId) . '/' . $quality . '.jpg';
    }
}

if (!function_exists('ytm_fmt_dur')) {
    function ytm_fmt_dur(int $seconds): string
    {
        if ($seconds <= 0) {
            return '--:--';
        }
        return gmdate($seconds >= 3600 ? 'G:i:s' : 'i:s', $seconds);
    }
}

if (!function_exists('ytm_fmt_total_dur')) {
    function ytm_fmt_total_dur(int $seconds): string
    {
        if ($seconds <= 0) {
            return '';
        }
        $h = intdiv($seconds, 3600);
        $m = intdiv($seconds % 3600, 60);
        if ($h > 0) {
            return $h . ' h ' . str_pad((string) $m, 2, '0', STR_PAD_LEFT) . ' min';
        }
        if ($m > 0) {
            return $m . ' min';
        }
        return $seconds . ' s';
    }
}

if (!function_exists('ytm_fmt_num')) {
    function ytm_fmt_num(int $value): string
    {
        if ($value >= 1000000000) {
            return number_format($value / 1000000000, 1, ',', '.') . ' bi';
        }
        if ($value >= 1000000) {
            return number_format($value / 1000000, 1, ',', '.') . ' mi';
        }
        if ($value >= 1000) {
            return number_format($value / 1000, 1, ',', '.') . ' mil';
        }
        return (string) $value;
    }
}

if (!function_exists('ytm_track_attrs')) {
    /** Atributos data-* de uma faixa para o JS montar a fila a partir do DOM. */
    function ytm_track_attrs(array $track, array $likedIds): string
    {
        $id = (string) $track['id'];
        $liked = isset($likedIds[$id]);
        $attrs = [
            'data-ytm-track' => '',
            'data-video-id' => $id,
            'data-title' => (string) ($track['title'] ?? ''),
            'data-artist' => (string) ($track['artist'] ?? ''),
            'data-duration' => (string) (int) ($track['duration'] ?? 0),
            'data-thumbnail' => (string) ($track['thumbnail'] ?? ''),
            'data-liked' => $liked ? '1' : '0',
        ];
        $out = '';
        foreach ($attrs as $name => $value) {
            $out .= ' ' . $name . '="' . htmlspecialchars($value) . '"';
        }
        return $out;
    }
}
