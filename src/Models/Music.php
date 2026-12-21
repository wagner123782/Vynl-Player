<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Models;

use PDO;
use Wagner\ProjetoC\Core\Database;

final class Music
{
    /** Lista com filtros opcionais: busca (q), gênero, só favoritas. */
    public function all(array $filter = []): array
    {
        $where = [];
        $params = [];
        if (!empty($filter['q'])) {
            $where[] = '(title LIKE ? OR artist LIKE ? OR album LIKE ? OR genre LIKE ?)';
            $like = '%' . $filter['q'] . '%';
            array_push($params, $like, $like, $like, $like);
        }
        if (!empty($filter['genre'])) {
            $where[] = 'genre = ?';
            $params[] = $filter['genre'];
        }
        if (!empty($filter['fav'])) {
            $where[] = 'favorite = 1';
        }
        $sql = 'SELECT * FROM musics'
            . ($where ? ' WHERE ' . implode(' AND ', $where) : '')
            . ' ORDER BY favorite DESC, created_at DESC, id DESC';
        $stmt = Database::connection()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public function find(int $id): ?array
    {
        $stmt = Database::connection()->prepare('SELECT * FROM musics WHERE id = ?');
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }

    public function create(array $d): int
    {
        $d['youtube_id'] ??= '';
        $stmt = Database::connection()->prepare(
            'INSERT INTO musics (title, artist, album, genre, file_path, original_name, cover, duration, youtube_id)
             VALUES (:title, :artist, :album, :genre, :file_path, :original_name, :cover, :duration, :youtube_id)'
        );
        $stmt->execute($d);
        return (int) Database::connection()->lastInsertId();
    }

    /** Música baixada de um vídeo do YouTube (evita baixar o mesmo vídeo duas vezes). */
    public function findByYoutubeId(string $youtubeId): ?array
    {
        $stmt = Database::connection()->prepare('SELECT * FROM musics WHERE youtube_id = ?');
        $stmt->execute([$youtubeId]);
        return $stmt->fetch() ?: null;
    }

    /** IDs do YouTube já baixados ('' nunca entra). */
    public function knownYoutubeIds(): array
    {
        return Database::connection()->query(
            "SELECT youtube_id FROM musics WHERE youtube_id <> ''"
        )->fetchAll(PDO::FETCH_COLUMN);
    }

    /** Mapa youtube_id => id da música já baixada. */
    public function knownYoutube(): array
    {
        $rows = Database::connection()->query(
            "SELECT youtube_id, id FROM musics WHERE youtube_id <> ''"
        )->fetchAll();
        $map = [];
        foreach ($rows as $row) {
            $map[(string) $row['youtube_id']] = (int) $row['id'];
        }
        return $map;
    }

    public function update(int $id, array $d): void
    {
        Database::connection()->prepare(
            'UPDATE musics SET title=:title, artist=:artist, album=:album, genre=:genre,
             cover=:cover, duration=:duration, favorite=:favorite WHERE id=:id'
        )->execute([
            'title' => $d['title'] ?? '',
            'artist' => $d['artist'] ?? '',
            'album' => $d['album'] ?? '',
            'genre' => $d['genre'] ?? '',
            'cover' => $d['cover'] ?? '',
            'duration' => $d['duration'] ?? 0,
            'favorite' => $d['favorite'] ?? 0,
            'id' => $id,
        ]);
    }

    public function delete(int $id): void
    {
        Database::connection()->prepare('DELETE FROM musics WHERE id = ?')->execute([$id]);
    }

    public function toggleFavorite(int $id): void
    {
        Database::connection()->prepare('UPDATE musics SET favorite = 1 - favorite WHERE id = ?')->execute([$id]);
    }

    /** file_path já cadastrados (para a sincronização da pasta). */
    public function knownFiles(): array
    {
        return Database::connection()->query('SELECT file_path FROM musics')->fetchAll(PDO::FETCH_COLUMN);
    }

    public function genres(): array
    {
        return Database::connection()->query(
            "SELECT DISTINCT genre FROM musics WHERE genre <> '' ORDER BY genre"
        )->fetchAll(PDO::FETCH_COLUMN);
    }

    public function stats(): array
    {
        $pdo = Database::connection();
        return [
            'total' => (int) $pdo->query('SELECT COUNT(*) FROM musics')->fetchColumn(),
            'favorites' => (int) $pdo->query('SELECT COUNT(*) FROM musics WHERE favorite = 1')->fetchColumn(),
            'duration' => (int) $pdo->query('SELECT COALESCE(SUM(duration),0) FROM musics')->fetchColumn(),
        ];
    }
}
