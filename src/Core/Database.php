<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Core;

use PDO;
use PDOException;

final class Database
{
    private static ?PDO $instance = null;

    public static function connection(): PDO
    {
        if (self::$instance === null) {
            $path = dirname(__DIR__, 2) . '/database/biblioteca.sqlite';
            if (!file_exists($path)) {
                throw new PDOException("Banco não existe. Rode: php database/seed.php");
            }
            self::$instance = new PDO('sqlite:' . $path);
            self::$instance->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            self::$instance->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
            self::$instance->exec('PRAGMA foreign_keys = ON');
            // Migração leve: coluna do download do YouTube em bancos antigos.
            $cols = self::$instance->query("PRAGMA table_info(musics)")->fetchAll(PDO::FETCH_COLUMN, 1);
            if (!in_array('youtube_id', $cols, true)) {
                self::$instance->exec("ALTER TABLE musics ADD COLUMN youtube_id TEXT NOT NULL DEFAULT ''");
            }
        }
        return self::$instance;
    }
}
