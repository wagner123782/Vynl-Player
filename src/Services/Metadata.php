<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Services;

/**
 * Lê título/artista/álbum/gênero/duração de um arquivo de áudio.
 * Usa ffprobe se existir; senão, só usa o nome do arquivo.
 */
final class Metadata
{
    public static function read(string $absolutePath): array
    {
        $data = ['title' => '', 'artist' => '', 'album' => '', 'genre' => '', 'duration' => 0];

        if (is_file($absolutePath) && trim((string) shell_exec('command -v ffprobe 2>/dev/null'))) {
            $cmd = 'ffprobe -v quiet -print_format json -show_format ' . escapeshellarg($absolutePath);
            $json = json_decode((string) shell_exec($cmd), true);
            $format = $json['format'] ?? [];
            $tags = array_change_key_case($format['tags'] ?? [], CASE_LOWER);
            $data['title'] = (string) ($tags['title'] ?? '');
            $data['artist'] = (string) ($tags['artist'] ?? '');
            $data['album'] = (string) ($tags['album'] ?? '');
            $data['genre'] = (string) ($tags['genre'] ?? '');
            $data['duration'] = isset($format['duration']) ? (int) round((float) $format['duration']) : 0;
        }

        if ($data['title'] === '') {
            $data['title'] = pathinfo($absolutePath, PATHINFO_FILENAME);
        }
        return $data;
    }

    /** Tenta extrair a capa embutida no arquivo (ffmpeg). Retorna o caminho destino ou ''. */
    public static function extractCover(string $absoluteAudio, string $absoluteDest): string
    {
        if (!trim((string) shell_exec('command -v ffmpeg 2>/dev/null'))) {
            return '';
        }
        $cmd = 'ffmpeg -y -v error -i ' . escapeshellarg($absoluteAudio)
            . ' -an -vcodec mjpeg -frames:v 1 ' . escapeshellarg($absoluteDest) . ' 2>/dev/null';
        shell_exec($cmd);
        return (is_file($absoluteDest) && filesize($absoluteDest) > 0) ? $absoluteDest : '';
    }

    public static function slugify(string $text): string
    {
        $text = (string) (function_exists('iconv') ? iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $text) : $text);
        $text = preg_replace('/[^a-zA-Z0-9]+/', '-', $text) ?? '';
        $text = trim($text, '-');
        return $text === '' ? 'musica' : substr(strtolower($text), 0, 60);
    }
}
