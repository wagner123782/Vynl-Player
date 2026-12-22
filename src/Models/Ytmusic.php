<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Models;

use PDO;
use Wagner\ProjetoC\Core\Database;

/**
 * Dados do módulo YouTube Music interno: cache de metadados dos vídeos (ytm_tracks),
 * playlists próprias, curtidas, histórico e cache do mix/rádio.
 * As tabelas são criadas automaticamente (CREATE TABLE IF NOT EXISTS).
 */
final class Ytmusic
{
    private const MIX_TTL = 21600; // 6 horas

    private static bool $schemaReady = false;

    public function __construct()
    {
        self::ensureSchema();
    }

    public static function ensureSchema(): void
    {
        if (self::$schemaReady) {
            return;
        }
        $pdo = Database::connection();
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS ytm_tracks (
                video_id    TEXT PRIMARY KEY,
                title       TEXT NOT NULL DEFAULT '',
                artist      TEXT NOT NULL DEFAULT '',
                duration    INTEGER NOT NULL DEFAULT 0,
                thumbnail   TEXT NOT NULL DEFAULT '',
                views       INTEGER NOT NULL DEFAULT 0,
                likes       INTEGER NOT NULL DEFAULT 0,
                description TEXT NOT NULL DEFAULT '',
                updated_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"
        );
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS ytm_playlists (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                name       TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"
        );
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS ytm_playlist_items (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                playlist_id INTEGER NOT NULL REFERENCES ytm_playlists(id) ON DELETE CASCADE,
                video_id    TEXT NOT NULL,
                position    INTEGER NOT NULL DEFAULT 0,
                created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (playlist_id, video_id)
            )"
        );
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS ytm_likes (
                video_id  TEXT PRIMARY KEY,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"
        );
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS ytm_history (
                video_id   TEXT PRIMARY KEY,
                played_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                play_count INTEGER NOT NULL DEFAULT 1
            )"
        );
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS ytm_mixes (
                video_id   TEXT PRIMARY KEY,
                tracks_json TEXT NOT NULL,
                fetched_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )"
        );
        self::$schemaReady = true;
    }

    /** @param array<string, mixed> $row */
    private function shape(array $row): array
    {
        return [
            'id' => (string) ($row['video_id'] ?? $row['id'] ?? ''),
            'title' => (string) ($row['title'] ?? ''),
            'artist' => (string) ($row['artist'] ?? ''),
            'duration' => (int) ($row['duration'] ?? 0),
            'thumbnail' => (string) ($row['thumbnail'] ?? ''),
            'views' => (int) ($row['views'] ?? 0),
            'likes' => (int) ($row['likes'] ?? 0),
            'description' => (string) ($row['description'] ?? ''),
        ];
    }

    private static function isVideoId(string $id): bool
    {
        return preg_match('/^[A-Za-z0-9_-]{11}$/', $id) === 1;
    }

    /** Salva/atualiza metadados de um vídeo sem apagar campos já conhecidos. */
    public function remember(array $track): void
    {
        $id = (string) ($track['id'] ?? $track['video_id'] ?? '');
        if (!self::isVideoId($id)) {
            return;
        }
        $stmt = Database::connection()->prepare(
            "INSERT INTO ytm_tracks (video_id, title, artist, duration, thumbnail, views, likes, description, updated_at)
             VALUES (:video_id, :title, :artist, :duration, :thumbnail, :views, :likes, :description, CURRENT_TIMESTAMP)
             ON CONFLICT(video_id) DO UPDATE SET
                title = CASE WHEN excluded.title <> '' THEN excluded.title ELSE ytm_tracks.title END,
                artist = CASE WHEN excluded.artist <> '' THEN excluded.artist ELSE ytm_tracks.artist END,
                duration = CASE WHEN excluded.duration > 0 THEN excluded.duration ELSE ytm_tracks.duration END,
                thumbnail = CASE WHEN excluded.thumbnail <> '' THEN excluded.thumbnail ELSE ytm_tracks.thumbnail END,
                views = CASE WHEN excluded.views > 0 THEN excluded.views ELSE ytm_tracks.views END,
                likes = CASE WHEN excluded.likes > 0 THEN excluded.likes ELSE ytm_tracks.likes END,
                description = CASE WHEN excluded.description <> '' THEN excluded.description ELSE ytm_tracks.description END,
                updated_at = CURRENT_TIMESTAMP"
        );
        $stmt->execute([
            'video_id' => $id,
            'title' => (string) ($track['title'] ?? ''),
            'artist' => (string) ($track['artist'] ?? ''),
            'duration' => max(0, (int) ($track['duration'] ?? 0)),
            'thumbnail' => (string) ($track['thumbnail'] ?? ''),
            'views' => max(0, (int) ($track['views'] ?? 0)),
            'likes' => max(0, (int) ($track['likes'] ?? 0)),
            'description' => (string) ($track['description'] ?? ''),
        ]);
    }

    public function track(string $videoId): ?array
    {
        if (!self::isVideoId($videoId)) {
            return null;
        }
        $stmt = Database::connection()->prepare('SELECT * FROM ytm_tracks WHERE video_id = ?');
        $stmt->execute([$videoId]);
        $row = $stmt->fetch();
        return $row ? $this->shape($row) : null;
    }

    // ----- Histórico -----

    public function recordPlay(array $track): void
    {
        $id = (string) ($track['id'] ?? '');
        if (!self::isVideoId($id)) {
            return;
        }
        $this->remember($track);
        $stmt = Database::connection()->prepare(
            'INSERT INTO ytm_history (video_id, played_at, play_count) VALUES (?, CURRENT_TIMESTAMP, 1)
             ON CONFLICT(video_id) DO UPDATE SET played_at = CURRENT_TIMESTAMP, play_count = play_count + 1'
        );
        $stmt->execute([$id]);
    }

    public function history(int $limit = 100): array
    {
        $limit = max(1, min($limit, 300));
        $rows = Database::connection()->query(
            "SELECT t.* FROM ytm_history h
             JOIN ytm_tracks t ON t.video_id = h.video_id
             ORDER BY h.played_at DESC, h.play_count DESC LIMIT $limit"
        )->fetchAll();
        return array_map(fn(array $r): array => $this->shape($r), $rows);
    }

    public function clearHistory(): void
    {
        Database::connection()->exec('DELETE FROM ytm_history');
    }

    // ----- Curtidas -----

    public function isLiked(string $videoId): bool
    {
        $stmt = Database::connection()->prepare('SELECT 1 FROM ytm_likes WHERE video_id = ?');
        $stmt->execute([$videoId]);
        return $stmt->fetchColumn() !== false;
    }

    /** Alterna a curtida e retorna o novo estado. */
    public function toggleLike(array $track): bool
    {
        $id = (string) ($track['id'] ?? '');
        if (!self::isVideoId($id)) {
            return false;
        }
        $this->remember($track);
        $pdo = Database::connection();
        if ($this->isLiked($id)) {
            $pdo->prepare('DELETE FROM ytm_likes WHERE video_id = ?')->execute([$id]);
            return false;
        }
        $pdo->prepare('INSERT OR IGNORE INTO ytm_likes (video_id) VALUES (?)')->execute([$id]);
        return true;
    }

    /** Mapa video_id => true para marcar as linhas das listas. */
    public function likedMap(): array
    {
        $ids = Database::connection()->query('SELECT video_id FROM ytm_likes')->fetchAll(PDO::FETCH_COLUMN);
        $map = [];
        foreach ($ids as $id) {
            $map[(string) $id] = true;
        }
        return $map;
    }

    public function likesCount(): int
    {
        return (int) Database::connection()->query('SELECT COUNT(*) FROM ytm_likes')->fetchColumn();
    }

    public function likes(int $limit = 200): array
    {
        $limit = max(1, min($limit, 500));
        $rows = Database::connection()->query(
            "SELECT t.* FROM ytm_likes l
             JOIN ytm_tracks t ON t.video_id = l.video_id
             ORDER BY l.created_at DESC, l.rowid DESC LIMIT $limit"
        )->fetchAll();
        return array_map(fn(array $r): array => $this->shape($r), $rows);
    }

    // ----- Playlists próprias -----

    /** @return array<int, array{id:int, name:string, created_at:string}> */
    public function playlists(): array
    {
        $rows = Database::connection()->query(
            'SELECT id, name, created_at FROM ytm_playlists ORDER BY created_at DESC, id DESC'
        )->fetchAll();
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
        }
        unset($row);
        return $rows;
    }

    /**
     * Playlists com contagem, duração total e até 4 IDs de capas.
     * @return array<int, array{id:int, name:string, created_at:string, item_count:int, total_duration:int, covers:array<int,string>}>
     */
    public function playlistsWithMeta(int $limit = 50): array
    {
        $limit = max(1, min($limit, 200));
        $pdo = Database::connection();
        $rows = $pdo->query(
            "SELECT p.id, p.name, p.created_at,
                (SELECT COUNT(*) FROM ytm_playlist_items i WHERE i.playlist_id = p.id) AS item_count,
                (SELECT COALESCE(SUM(t.duration), 0) FROM ytm_playlist_items i
                    JOIN ytm_tracks t ON t.video_id = i.video_id WHERE i.playlist_id = p.id) AS total_duration
             FROM ytm_playlists p
             ORDER BY p.created_at DESC, p.id DESC LIMIT $limit"
        )->fetchAll();
        $coverStmt = $pdo->prepare(
            'SELECT video_id FROM ytm_playlist_items WHERE playlist_id = ? ORDER BY position, id LIMIT 4'
        );
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id'];
            $row['item_count'] = (int) $row['item_count'];
            $row['total_duration'] = (int) $row['total_duration'];
            $coverStmt->execute([$row['id']]);
            $row['covers'] = array_map('strval', $coverStmt->fetchAll(PDO::FETCH_COLUMN));
        }
        unset($row);
        return $rows;
    }

    public function playlist(int $id): ?array
    {
        $stmt = Database::connection()->prepare(
            'SELECT p.*, (SELECT COUNT(*) FROM ytm_playlist_items i WHERE i.playlist_id = p.id) AS item_count,
                    (SELECT COALESCE(SUM(t.duration), 0) FROM ytm_playlist_items i
                        JOIN ytm_tracks t ON t.video_id = i.video_id WHERE i.playlist_id = p.id) AS total_duration
             FROM ytm_playlists p WHERE p.id = ?'
        );
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $row['id'] = (int) $row['id'];
        $row['item_count'] = (int) $row['item_count'];
        $row['total_duration'] = (int) $row['total_duration'];
        return $row;
    }

    public function createPlaylist(string $name): int
    {
        $stmt = Database::connection()->prepare('INSERT INTO ytm_playlists (name) VALUES (?)');
        $stmt->execute([$name]);
        return (int) Database::connection()->lastInsertId();
    }

    public function renamePlaylist(int $id, string $name): void
    {
        Database::connection()->prepare('UPDATE ytm_playlists SET name = ? WHERE id = ?')->execute([$name, $id]);
    }

    public function deletePlaylist(int $id): void
    {
        $pdo = Database::connection();
        $pdo->prepare('DELETE FROM ytm_playlist_items WHERE playlist_id = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM ytm_playlists WHERE id = ?')->execute([$id]);
    }

    public function playlistItemCount(int $id): int
    {
        $stmt = Database::connection()->prepare('SELECT COUNT(*) FROM ytm_playlist_items WHERE playlist_id = ?');
        $stmt->execute([$id]);
        return (int) $stmt->fetchColumn();
    }

    /** @return array<int, array> faixas da playlist (mesmo formato de search()) */
    public function playlistItems(int $playlistId): array
    {
        $stmt = Database::connection()->prepare(
            'SELECT t.* FROM ytm_playlist_items i
             JOIN ytm_tracks t ON t.video_id = i.video_id
             WHERE i.playlist_id = ? ORDER BY i.position, i.id'
        );
        $stmt->execute([$playlistId]);
        return array_map(fn(array $r): array => $this->shape($r), $stmt->fetchAll());
    }

    /** Adiciona uma faixa; retorna false se já estava na playlist. */
    public function addToPlaylist(int $playlistId, array $track): bool
    {
        $videoId = (string) ($track['id'] ?? '');
        if (!self::isVideoId($videoId)) {
            return false;
        }
        $this->remember($track);
        $pdo = Database::connection();
        $exists = $pdo->prepare('SELECT 1 FROM ytm_playlist_items WHERE playlist_id = ? AND video_id = ?');
        $exists->execute([$playlistId, $videoId]);
        if ($exists->fetchColumn() !== false) {
            return false;
        }
        $posStmt = $pdo->prepare('SELECT COALESCE(MAX(position), -1) + 1 FROM ytm_playlist_items WHERE playlist_id = ?');
        $posStmt->execute([$playlistId]);
        $position = (int) $posStmt->fetchColumn();
        $pdo->prepare(
            'INSERT INTO ytm_playlist_items (playlist_id, video_id, position) VALUES (?, ?, ?)'
        )->execute([$playlistId, $videoId, $position]);
        return true;
    }

    public function removeFromPlaylist(int $playlistId, string $videoId): void
    {
        Database::connection()->prepare(
            'DELETE FROM ytm_playlist_items WHERE playlist_id = ? AND video_id = ?'
        )->execute([$playlistId, $videoId]);
    }

    /** Cria uma playlist e adiciona várias faixas (ignora repetidas). */
    public function createPlaylistWithTracks(string $name, array $tracks): int
    {
        $pdo = Database::connection();
        $pdo->beginTransaction();
        try {
            $id = $this->createPlaylist($name);
            $seen = [];
            foreach ($tracks as $track) {
                if (!is_array($track)) {
                    continue;
                }
                $videoId = (string) ($track['id'] ?? '');
                if (!self::isVideoId($videoId) || isset($seen[$videoId])) {
                    continue;
                }
                if ($this->addToPlaylist($id, $track)) {
                    $seen[$videoId] = true;
                }
            }
            $pdo->commit();
            return $id;
        } catch (\Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }

    // ----- Cache do mix (rádio) -----

    /** @return array<int, array>|null lista em cache (válida por 6h) ou null */
    public function mixCache(string $videoId): ?array
    {
        if (!self::isVideoId($videoId)) {
            return null;
        }
        $stmt = Database::connection()->prepare('SELECT tracks_json, fetched_at FROM ytm_mixes WHERE video_id = ?');
        $stmt->execute([$videoId]);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $fetched = strtotime((string) $row['fetched_at'] . ' UTC');
        if ($fetched === false || time() - $fetched > self::MIX_TTL) {
            return null;
        }
        $tracks = json_decode((string) $row['tracks_json'], true);
        return is_array($tracks) ? $tracks : null;
    }

    public function saveMix(string $videoId, array $tracks): void
    {
        if (!self::isVideoId($videoId)) {
            return;
        }
        $stmt = Database::connection()->prepare(
            'INSERT INTO ytm_mixes (video_id, tracks_json, fetched_at) VALUES (?, ?, CURRENT_TIMESTAMP)
             ON CONFLICT(video_id) DO UPDATE SET tracks_json = excluded.tracks_json, fetched_at = CURRENT_TIMESTAMP'
        );
        $stmt->execute([$videoId, json_encode(array_values($tracks), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
    }
}
