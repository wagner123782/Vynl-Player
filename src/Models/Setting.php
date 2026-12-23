<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Models;

use PDO;
use Wagner\ProjetoC\Core\Database;

/**
 * Preferências visuais do app (tema e fundo personalizado).
 * A tabela `settings` é criada automaticamente em bancos antigos.
 */
final class Setting
{
    private const DEFAULTS = [
        'theme' => 'default',
        'background' => '',
        'background_veil' => '55',
        'float_enabled' => '0',
        'float_chars' => '["✨","🎵","💿","⭐","🎧","👾"]',
        'float_gifs' => '[]',
        'float_count' => '10',
        'float_speed' => 'normal',
    ];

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
        Database::connection()->exec(
            'CREATE TABLE IF NOT EXISTS settings (
                key   TEXT PRIMARY KEY,
                value TEXT NOT NULL DEFAULT \'\'
            )'
        );
        self::$schemaReady = true;
    }

    /** @return array<string, string> */
    public function all(): array
    {
        $rows = Database::connection()->query('SELECT key, value FROM settings')->fetchAll();
        $values = self::DEFAULTS;
        foreach ($rows as $row) {
            $values[(string) $row['key']] = (string) $row['value'];
        }

        return $values;
    }

    public function get(string $key, string $default = ''): string
    {
        $stmt = Database::connection()->prepare('SELECT value FROM settings WHERE key = ?');
        $stmt->execute([$key]);
        $value = $stmt->fetchColumn();

        return $value === false ? (self::DEFAULTS[$key] ?? $default) : (string) $value;
    }

    public function set(string $key, string $value): void
    {
        $stmt = Database::connection()->prepare(
            'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'
        );
        $stmt->execute([$key, $value]);
    }
}
