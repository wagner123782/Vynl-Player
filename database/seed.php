<?php
declare(strict_types=1);
/**
 * (Re)cria database/biblioteca.sqlite e importa tudo que já está em public/musics/.
 * Uso: php database/seed.php
 * ATENÇÃO: apaga o banco anterior (os arquivos de áudio NÃO são apagados).
 */

require dirname(__DIR__) . '/vendor/autoload.php';

use Wagner\ProjetoC\Models\Music;
use Wagner\ProjetoC\Services\Metadata;

$root = dirname(__DIR__);
$dbPath = __DIR__ . '/biblioteca.sqlite';
@unlink($dbPath);
if (!is_dir($root . '/public/musics')) {
    mkdir($root . '/public/musics', 0777, true);
}
if (!is_dir($root . '/public/covers')) {
    mkdir($root . '/public/covers', 0777, true);
}

$pdo = new PDO('sqlite:' . $dbPath);
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec(file_get_contents(__DIR__ . '/schema.sql'));

$model = new Music();
$imported = 0;
foreach (glob($root . '/public/musics/*') as $path) {
    if (!is_file($path)) {
        continue;
    }
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if (!in_array($ext, ['mp3', 'wav', 'ogg', 'm4a'], true)) {
        continue;
    }
    $meta = Metadata::read($path);
    $id = $model->create([
        'title' => $meta['title'], 'artist' => $meta['artist'], 'album' => $meta['album'],
        'genre' => $meta['genre'], 'file_path' => 'musics/' . basename($path),
        'original_name' => basename($path), 'cover' => '', 'duration' => $meta['duration'],
    ]);
    $dest = $root . '/public/covers/capa-' . $id . '.jpg';
    if (Metadata::extractCover($path, $dest) !== '') {
        $m = $model->find($id);
        $m['cover'] = 'covers/capa-' . $id . '.jpg';
        $model->update($id, $m);
    }
    $imported++;
    echo "importado: {$meta['title']}\n";
}
echo "OK: {$imported} música(s) na biblioteca.\n";
