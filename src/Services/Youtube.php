<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Services;

use RuntimeException;

/**
 * Busca e download de áudio do YouTube via yt-dlp (binário externo, como ffprobe/ffmpeg).
 *
 * - search(): `ytsearchN:` em modo --flat-playlist (rápido); a miniatura é montada
 *   pela URL padrão do YouTube (i.ytimg.com/vi/{id}/hqdefault.jpg), pois o modo
 *   flat não devolve thumbnail.
 * - info(): metadados completos de um vídeo (para colar link direto).
 * - download(): baixa só o áudio e converte para MP3 com metadados + capa embutida.
 */
final class Youtube
{
    /** Caminho do binário yt-dlp, ou null se não estiver instalado. */
    public static function binary(): ?string
    {
        $home = getenv('HOME') ?: ($_SERVER['HOME'] ?? '');
        $candidates = [
            ($home !== '' ? $home . '/.local/bin/yt-dlp' : ''),
            '/usr/local/bin/yt-dlp',
            '/usr/bin/yt-dlp',
        ];
        foreach ($candidates as $path) {
            if ($path !== '' && is_file($path) && is_executable($path)) {
                return $path;
            }
        }
        $found = trim((string) shell_exec('command -v yt-dlp 2>/dev/null'));
        return $found !== '' ? $found : null;
    }

    public static function available(): bool
    {
        return self::binary() !== null;
    }

    /** Extrai o ID (11 chars) de um link do YouTube. Aceita watch, youtu.be, shorts e music. */
    public static function extractVideoId(string $text): ?string
    {
        $text = trim($text);
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $text)) {
            return $text;
        }
        if (!preg_match('#^https?://#i', $text)) {
            $text = 'https://' . $text;
        }
        $host = strtolower((string) parse_url($text, PHP_URL_HOST));
        $path = (string) parse_url($text, PHP_URL_PATH);
        if (in_array($host, ['www.youtube.com', 'youtube.com', 'm.youtube.com', 'music.youtube.com'], true)) {
            if (preg_match('#^/(?:shorts|live|embed)/([A-Za-z0-9_-]{11})#', $path, $m)) {
                return $m[1];
            }
            parse_str((string) parse_url($text, PHP_URL_QUERY), $query);
            $v = (string) ($query['v'] ?? '');
            return preg_match('/^[A-Za-z0-9_-]{11}$/', $v) ? $v : null;
        }
        if ($host === 'youtu.be' && preg_match('#^/([A-Za-z0-9_-]{11})#', $path, $m)) {
            return $m[1];
        }
        return null;
    }

    public static function isUrl(string $text): bool
    {
        return self::extractVideoId($text) !== null
            && preg_match('#^(?:https?://)?(?:[\w-]+\.)*(?:youtube\.com|youtu\.be)/#i', trim($text)) === 1;
    }

    public static function watchUrl(string $videoId): string
    {
        return 'https://www.youtube.com/watch?v=' . $videoId;
    }

    /** Extrai o ID de uma playlist (list=...) de um link, ou aceita o ID puro colado. */
    public static function extractPlaylistId(string $text): ?string
    {
        $text = trim($text);
        if (preg_match('/^[A-Za-z0-9_-]{10,64}$/', $text)) {
            return $text;
        }
        if (!preg_match('#^https?://#i', $text)) {
            $text = 'https://' . $text;
        }
        parse_str((string) parse_url($text, PHP_URL_QUERY), $query);
        $list = (string) ($query['list'] ?? '');
        return preg_match('/^[A-Za-z0-9_-]{10,64}$/', $list) === 1 ? $list : null;
    }

    public static function playlistUrl(string $playlistId): string
    {
        return 'https://www.youtube.com/playlist?list=' . $playlistId;
    }

    /**
     * Título/canal/total + primeiras faixas de uma playlist (máx. $limit, padrão 50).
     * @return array{id:string,title:string,artist:string,total:int,entries:array<int,array>}|null
     */
    public static function playlistInfo(string $idOrUrl, int $limit = 50): ?array
    {
        $playlistId = self::extractPlaylistId($idOrUrl);
        if ($playlistId === null) {
            return null;
        }
        $limit = max(1, min($limit, 50));
        [$exit, $stdout] = self::run([
            '--flat-playlist', '--dump-single-json', '--no-warnings',
            '--playlist-items', '1:' . $limit,
            self::playlistUrl($playlistId),
        ]);
        if ($exit !== 0) {
            return null;
        }
        $d = json_decode($stdout, true);
        if (!is_array($d)) {
            return null;
        }
        $entries = [];
        foreach (($d['entries'] ?? []) as $entry) {
            if (!is_array($entry) || empty($entry['id'])) {
                continue;
            }
            $id = (string) $entry['id'];
            if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1) {
                continue;
            }
            $entries[] = [
                'id' => $id,
                'title' => (string) ($entry['title'] ?? 'Sem título'),
                'artist' => (string) ($entry['channel'] ?? $entry['uploader'] ?? ''),
                'duration' => isset($entry['duration']) ? (int) round((float) $entry['duration']) : 0,
                'views' => (int) ($entry['view_count'] ?? 0),
                'thumbnail' => self::thumbnailUrl($id),
                'url' => self::watchUrl($id),
            ];
        }
        return [
            'id' => (string) ($d['id'] ?? $playlistId),
            'title' => (string) ($d['title'] ?? 'Playlist do YouTube'),
            'artist' => (string) ($d['channel'] ?? $d['uploader'] ?? ''),
            'total' => (int) ($d['playlist_count'] ?? count($entries)),
            'entries' => $entries,
        ];
    }

    public static function thumbnailUrl(string $videoId): string
    {
        return 'https://i.ytimg.com/vi/' . $videoId . '/hqdefault.jpg';
    }

    /**
     * Mix/rádio automática do YouTube a partir de um vídeo (lista `RD{id}`):
     * inclui o próprio vídeo e os relacionados na ordem do mix.
     * @return array<int, array{id:string,title:string,artist:string,duration:int,views:int,thumbnail:string,url:string}>
     */
    public static function mix(string $videoId, int $limit = 20): array
    {
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId) !== 1) {
            return [];
        }
        $limit = max(1, min($limit, 50));
        [$exit, $stdout] = self::run([
            '--flat-playlist', '--dump-single-json', '--no-warnings',
            '--playlist-items', '1:' . $limit,
            'https://www.youtube.com/watch?v=' . $videoId . '&list=RD' . $videoId,
        ]);
        if ($exit !== 0) {
            return [];
        }
        $d = json_decode($stdout, true);
        if (!is_array($d)) {
            return [];
        }
        $out = [];
        foreach (($d['entries'] ?? []) as $entry) {
            if (!is_array($entry) || empty($entry['id'])) {
                continue;
            }
            $id = (string) $entry['id'];
            if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1 || isset($out[$id])) {
                continue;
            }
            $out[$id] = [
                'id' => $id,
                'title' => (string) ($entry['title'] ?? 'Sem título'),
                'artist' => (string) ($entry['channel'] ?? $entry['uploader'] ?? ''),
                'duration' => isset($entry['duration']) ? (int) round((float) $entry['duration']) : 0,
                'views' => (int) ($entry['view_count'] ?? 0),
                'thumbnail' => self::thumbnailUrl($id),
                'url' => self::watchUrl($id),
            ];
        }
        return array_values($out);
    }

    /**
     * Busca vídeos. Se $query for um link do YouTube, devolve só aquele vídeo.
     * @return array<int, array{id:string,title:string,artist:string,duration:int,views:int,thumbnail:string,url:string}>
     */
    public static function search(string $query, int $limit = 20): array
    {
        $query = trim($query);
        if ($query === '') {
            return [];
        }

        $videoId = self::extractVideoId($query);
        if ($videoId !== null && self::isUrl($query)) {
            $info = self::info($videoId);
            return $info !== null ? [$info] : [];
        }

        $limit = max(1, min($limit, 30));
        [$exit, $stdout] = self::run([
            '--flat-playlist', '--dump-json', '--no-warnings', '--no-playlist',
            'ytsearch' . $limit . ':' . $query,
        ]);

        $results = [];
        foreach (explode("\n", $stdout) as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] !== '{') {
                continue;
            }
            $d = json_decode($line, true);
            if (!is_array($d) || empty($d['id'])) {
                continue;
            }
            $id = (string) $d['id'];
            if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1) {
                continue;
            }
            $results[] = [
                'id' => $id,
                'title' => (string) ($d['title'] ?? 'Sem título'),
                'artist' => (string) ($d['channel'] ?? $d['uploader'] ?? ''),
                'duration' => isset($d['duration']) ? (int) round((float) $d['duration']) : 0,
                'views' => (int) ($d['view_count'] ?? 0),
                'thumbnail' => self::thumbnailUrl($id),
                'url' => self::watchUrl($id),
            ];
        }
        if ($results === [] && $exit !== 0) {
            throw new RuntimeException('A busca no YouTube falhou. Verifique a conexão e tente de novo.');
        }
        return $results;
    }

    /** Metadados completos de um vídeo (ID ou link). @return array|null mesmo formato de search() */
    public static function info(string $idOrUrl): ?array
    {
        $id = self::extractVideoId($idOrUrl);
        if ($id === null) {
            return null;
        }
        [$exit, $stdout] = self::run([
            '--dump-single-json', '--no-warnings', '--no-playlist', '--skip-download',
            self::watchUrl($id),
        ]);
        if ($exit !== 0) {
            return null;
        }
        $d = json_decode($stdout, true);
        if (!is_array($d) || empty($d['id'])) {
            return null;
        }
        return [
            'id' => (string) $d['id'],
            'title' => (string) ($d['title'] ?? 'Sem título'),
            'artist' => (string) ($d['artist'] ?? $d['channel'] ?? $d['uploader'] ?? ''),
            'duration' => isset($d['duration']) ? (int) round((float) $d['duration']) : 0,
            'views' => (int) ($d['view_count'] ?? 0),
            'thumbnail' => (string) ($d['thumbnail'] ?? self::thumbnailUrl($id)),
            'url' => self::watchUrl($id),
            'description' => (string) ($d['description'] ?? ''),
            'likes' => (int) ($d['like_count'] ?? 0),
        ];
    }

    /** URL do player embutido (iframe) — assistir sem sair do site, estilo YouTube Music. */
    public static function embedUrl(string $videoId, bool $autoplay = false): string
    {
        return 'https://www.youtube-nocookie.com/embed/' . $videoId
            . '?autoplay=' . ($autoplay ? '1' : '0') . '&rel=0&modestbranding=1';
    }

    /**
     * Baixa o áudio do vídeo como MP3 em $destDir/$baseName.mp3 (metadados + capa embutida).
     * Retorna o caminho absoluto do arquivo gerado.
     */
    public static function download(string $videoId, string $destDir, string $baseName): string
    {
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId) !== 1) {
            throw new RuntimeException('ID de vídeo inválido.');
        }
        if (!is_dir($destDir) && !mkdir($destDir, 0775, true) && !is_dir($destDir)) {
            throw new RuntimeException('Não foi possível criar a pasta de músicas.');
        }
        $template = $destDir . '/' . $baseName . '.%(ext)s';
        [$exit, $stdout, $stderr] = self::run([
            '-x', '--audio-format', 'mp3', '--audio-quality', '0',
            '--embed-thumbnail', '--add-metadata',
            '--no-playlist', '--no-warnings',
            '-o', $template,
            '--print', 'after_move:filepath',
            self::watchUrl($videoId),
        ]);
        $file = '';
        foreach (array_reverse(explode("\n", $stdout)) as $line) {
            $line = trim($line);
            if ($line !== '' && is_file($line)) {
                $file = $line;
                break;
            }
        }
        if ($exit !== 0 || $file === '') {
            $detail = self::cleanError($stderr);
            throw new RuntimeException(
                'Não foi possível baixar este vídeo do YouTube.'
                . ($detail !== '' ? ' ' . $detail : ' Verifique a conexão e tente de novo.')
            );
        }
        return $file;
    }

    /** Baixa a miniatura (maxresdefault, fallback hqdefault) para $destAbs. Retorna o caminho ou ''. */
    public static function downloadThumbnail(string $videoId, string $destAbs): string
    {
        foreach (['maxresdefault.jpg', 'hqdefault.jpg'] as $name) {
            $url = 'https://i.ytimg.com/vi/' . $videoId . '/' . $name;
            $data = @file_get_contents($url, false, stream_context_create([
                'http' => ['timeout' => 15, 'ignore_errors' => true],
            ]));
            if ($data !== false && strlen($data) > 1024 && @getimagesizefromstring($data)) {
                if (file_put_contents($destAbs, $data) !== false) {
                    return $destAbs;
                }
            }
        }
        return '';
    }

    /** Executa o yt-dlp sem shell (array de args). Retorna [exitCode, stdout, stderr]. */
    private static function run(array $args): array
    {
        $bin = self::binary();
        if ($bin === null) {
            throw new RuntimeException('yt-dlp não encontrado. Instale com: pipx install yt-dlp');
        }
        $descriptors = [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']];
        $proc = proc_open(array_merge([$bin], $args), $descriptors, $pipes);
        if (!is_resource($proc)) {
            throw new RuntimeException('Não foi possível executar o yt-dlp.');
        }
        fclose($pipes[0]);
        $stdout = (string) stream_get_contents($pipes[1]);
        fclose($pipes[1]);
        $stderr = (string) stream_get_contents($pipes[2]);
        fclose($pipes[2]);
        $exit = proc_close($proc);
        return [$exit, $stdout, $stderr];
    }

    /** Última linha útil de um erro do yt-dlp (sem o prefixo "ERROR: [youtube] id: "). */
    private static function cleanError(string $stderr): string
    {
        $lines = array_values(array_filter(array_map('trim', explode("\n", $stderr))));
        if ($lines === []) {
            return '';
        }
        $last = (string) end($lines);
        $last = preg_replace('/^ERROR:\s*(\[[^\]]+\]\s*\S+:\s*)?/i', '', $last) ?? $last;
        return strlen($last) > 220 ? substr($last, 0, 220) . '…' : $last;
    }
}
