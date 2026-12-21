<?php
declare(strict_types=1);

if (PHP_SAPI === 'cli-server') {
    // Arquivo estático (css/js/músicas/capas): o próprio servidor entrega.
    // rawurldecode para funcionar com espaços/acentos (%20) no nome do arquivo.
    $path = rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
    $root = realpath(__DIR__);
    $file = realpath(__DIR__ . $path);
    if ($file !== false && $root !== false && str_starts_with($file, $root . DIRECTORY_SEPARATOR) && is_file($file)) {
        return false;
    }
}

require dirname(__DIR__) . '/vendor/autoload.php';

use Wagner\ProjetoC\Core\Router;
use Wagner\ProjetoC\Controllers\{HomeController, MusicController, YoutubeController};

$router = new Router();

// --- Rotas: biblioteca pessoal ---
$router->get('/', fn() => (new HomeController())->index());
$router->get('/upload', fn() => (new MusicController())->uploadForm());
$router->post('/upload', fn() => (new MusicController())->store());
$router->post('/sync', fn() => (new MusicController())->sync());
$router->get('/youtube', fn() => (new YoutubeController())->index());
$router->get('/youtube/watch/{id}', fn(string $id) => (new YoutubeController())->watch($id));
$router->post('/youtube/download', fn() => (new YoutubeController())->download());
$router->post('/youtube/download-playlist', fn() => (new YoutubeController())->downloadPlaylist());
$router->get('/music/{id}', fn(string $id) => (new MusicController())->show($id));
$router->post('/music/{id}/update', fn(string $id) => (new MusicController())->update($id));
$router->post('/music/{id}/favorite', fn(string $id) => (new MusicController())->favorite($id));
$router->post('/music/{id}/delete', fn(string $id) => (new MusicController())->destroy($id));

$router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
