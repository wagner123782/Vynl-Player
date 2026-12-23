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
use Wagner\ProjetoC\Controllers\{HomeController, MusicController, SettingsController, YoutubeController, YtmusicController};

$router = new Router();

// --- Rotas: biblioteca pessoal ---
$router->get('/', fn() => (new HomeController())->index());
$router->get('/upload', fn() => (new MusicController())->uploadForm());
$router->post('/upload', fn() => (new MusicController())->store());
$router->post('/sync', fn() => (new MusicController())->sync());
$router->get('/settings', fn() => (new SettingsController())->index());
$router->post('/settings/theme', fn() => (new SettingsController())->theme());
$router->post('/settings/background', fn() => (new SettingsController())->background());
$router->post('/settings/background/remove', fn() => (new SettingsController())->removeBackground());
$router->post('/settings/floats', fn() => (new SettingsController())->floats());
$router->post('/settings/floats/gifs', fn() => (new SettingsController())->uploadFloats());
$router->post('/settings/floats/gifs/remove', fn() => (new SettingsController())->removeFloatGif());
$router->get('/youtube', fn() => (new YoutubeController())->index());
$router->get('/youtube/watch/{id}', fn(string $id) => (new YoutubeController())->watch($id));
$router->post('/youtube/download', fn() => (new YoutubeController())->download());
$router->post('/youtube/download-playlist', fn() => (new YoutubeController())->downloadPlaylist());
// --- YouTube Music interno ---
$router->get('/ytmusic', fn() => (new YtmusicController())->index());
$router->get('/ytmusic/search', fn() => (new YtmusicController())->search());
$router->get('/ytmusic/watch/{id}', fn(string $id) => (new YtmusicController())->watch($id));
$router->get('/ytmusic/playlist/{id}', fn(string $id) => (new YtmusicController())->externalPlaylist($id));
$router->post('/ytmusic/playlist/{id}/save', fn(string $id) => (new YtmusicController())->saveExternalPlaylist($id));
$router->get('/ytmusic/playlists', fn() => (new YtmusicController())->playlists());
$router->post('/ytmusic/playlists', fn() => (new YtmusicController())->createPlaylist());
$router->get('/ytmusic/p/{id}', fn(string $id) => (new YtmusicController())->playlist($id));
$router->post('/ytmusic/p/{id}/rename', fn(string $id) => (new YtmusicController())->renamePlaylist($id));
$router->post('/ytmusic/p/{id}/delete', fn(string $id) => (new YtmusicController())->deletePlaylist($id));
$router->get('/ytmusic/likes', fn() => (new YtmusicController())->likes());
$router->get('/ytmusic/history', fn() => (new YtmusicController())->history());
$router->post('/ytmusic/history/clear', fn() => (new YtmusicController())->clearHistory());
$router->post('/ytmusic/api/like', fn() => (new YtmusicController())->apiLike());
$router->post('/ytmusic/api/played', fn() => (new YtmusicController())->apiPlayed());
$router->post('/ytmusic/api/playlist/new', fn() => (new YtmusicController())->apiPlaylistNew());
$router->post('/ytmusic/api/playlist/{id}/add', fn(string $id) => (new YtmusicController())->apiPlaylistAdd($id));
$router->post('/ytmusic/api/playlist/{id}/remove', fn(string $id) => (new YtmusicController())->apiPlaylistRemove($id));
$router->post('/ytmusic/api/queue-playlist', fn() => (new YtmusicController())->apiQueuePlaylist());
$router->get('/ytmusic/api/radio/{id}', fn(string $id) => (new YtmusicController())->apiRadio($id));
$router->get('/music/{id}', fn(string $id) => (new MusicController())->show($id));
$router->post('/music/{id}/update', fn(string $id) => (new MusicController())->update($id));
$router->post('/music/{id}/favorite', fn(string $id) => (new MusicController())->favorite($id));
$router->post('/music/{id}/delete', fn(string $id) => (new MusicController())->destroy($id));

$router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
