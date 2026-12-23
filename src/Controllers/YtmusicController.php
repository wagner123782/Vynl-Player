<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Controllers;

use RuntimeException;
use Wagner\ProjetoC\Core\Controller;
use Wagner\ProjetoC\Models\Ytmusic;
use Wagner\ProjetoC\Services\Youtube;

/**
 * YouTube Music interno: player persistente (iframe API) + busca, rádio/mix,
 * playlists próprias, curtidas e histórico. As páginas navegam via partial
 * (header X-YTM-Partial) para a música não parar.
 */
final class YtmusicController extends Controller
{
    private const MIX_LIMIT = 20;
    private Ytmusic $model;

    public function __construct()
    {
        $this->model = new Ytmusic();
    }

    /** GET /ytmusic — início (boas-vindas, histórico, playlists, curtidas, rádio). */
    public function index(): void
    {
        $this->render('ytmusic/home', [
            'title' => 'Início',
            'history' => $this->model->history(8),
            'likes' => $this->model->likes(6),
            'playlists' => $this->model->playlistsWithMeta(6),
            'ytAvailable' => Youtube::available(),
        ]);
    }

    /** GET /ytmusic/search?q= — busca no YouTube (ou resolução de link/playlist). */
    public function search(): void
    {
        $q = trim((string) ($_GET['q'] ?? ''));
        $playlistParam = trim((string) ($_GET['playlist'] ?? ''));
        if ($playlistParam !== '') {
            $playlistId = Youtube::extractPlaylistId($playlistParam);
            if ($playlistId !== null) {
                $this->redirect('/ytmusic/playlist/' . rawurlencode($playlistId));
            }
        }
        if ($q !== '' && Youtube::extractPlaylistId($q) !== null && Youtube::extractVideoId($q) === null) {
            $this->redirect('/ytmusic/playlist/' . rawurlencode((string) Youtube::extractPlaylistId($q)));
        }

        $results = [];
        $error = null;
        if ($q !== '') {
            if (!Youtube::available()) {
                $error = 'yt-dlp não encontrado no sistema. Instale com: pipx install yt-dlp';
            } else {
                try {
                    $results = Youtube::search($q, 20);
                    if ($results === []) {
                        $error = 'Nenhum resultado para essa busca.';
                    }
                    foreach ($results as $track) {
                        $this->model->remember($track);
                    }
                } catch (RuntimeException $e) {
                    $error = $e->getMessage();
                }
            }
        }

        $titleQuery = $q !== '' ? (mb_strlen($q) > 48 ? mb_substr($q, 0, 48) . '…' : $q) : '';
        $this->render('ytmusic/search', [
            'title' => $titleQuery !== '' ? 'Buscar: ' . $titleQuery : 'Buscar',
            'q' => $q,
            'results' => $results,
            'error' => $error,
            'ytAvailable' => Youtube::available(),
        ]);
    }

    /** GET /ytmusic/watch/{id} — página do vídeo (tocar, vídeo, mix, descrição). */
    public function watch(string $id): void
    {
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1) {
            $this->redirect('/ytmusic?erro=' . urlencode('Vídeo inválido.'));
        }

        $available = Youtube::available();
        $track = $this->model->track($id);
        $error = null;

        if ($available && ($track === null || $track['description'] === '')) {
            try {
                $info = Youtube::info($id);
                if ($info !== null) {
                    $this->model->remember($info);
                    $track = $this->model->track($id) ?? $track;
                }
            } catch (RuntimeException $e) {
                $error = $e->getMessage();
            }
        }
        if (!$available) {
            $error = 'yt-dlp não encontrado: dados do vídeo e mix podem ficar indisponíveis, mas o player funciona.';
        } elseif ($track === null && $error === null) {
            $error = 'Não foi possível obter os dados deste vídeo (pode estar indisponível). O player abaixo ainda pode funcionar.';
        }

        $track ??= [
            'id' => $id,
            'title' => 'Vídeo do YouTube',
            'artist' => '',
            'duration' => 0,
            'thumbnail' => '',
            'views' => 0,
            'likes' => 0,
            'description' => '',
        ];
        $track['id'] = $id;

        $mix = array_values(array_filter(
            $this->mixFor($id),
            fn(array $t): bool => $t['id'] !== $id
        ));

        $this->render('ytmusic/watch', [
            'title' => $track['title'] !== '' ? $track['title'] : 'Vídeo do YouTube',
            'track' => $track,
            'mix' => $mix,
            'error' => $error,
            'ytAvailable' => $available,
        ]);
    }

    /** GET /ytmusic/playlist/{id} — playlist pública do YouTube (via yt-dlp). */
    public function externalPlaylist(string $id): void
    {
        $playlistId = Youtube::extractPlaylistId(rawurldecode($id));
        if ($playlistId === null) {
            $this->redirect('/ytmusic?erro=' . urlencode('Playlist inválida.'));
        }

        $playlist = null;
        $error = null;
        if (!Youtube::available()) {
            $error = 'yt-dlp não encontrado no sistema. Instale com: pipx install yt-dlp';
        } else {
            try {
                $playlist = Youtube::playlistInfo($playlistId);
            } catch (RuntimeException) {
                $playlist = null;
            }
            if ($playlist === null) {
                $error = 'Não foi possível carregar essa playlist (link inválido, privada ou indisponível).';
            } else {
                foreach ($playlist['entries'] as $entry) {
                    $this->model->remember($entry);
                }
            }
        }

        $this->render('ytmusic/playlist', [
            'title' => $playlist['title'] ?? 'Playlist do YouTube',
            'playlist' => $playlist,
            'playlistId' => $playlistId,
            'tracks' => $playlist['entries'] ?? [],
            'error' => $error,
        ]);
    }

    /** POST /ytmusic/playlist/{id}/save — salva uma playlist externa na biblioteca interna. */
    public function saveExternalPlaylist(string $id): void
    {
        $playlistId = Youtube::extractPlaylistId(rawurldecode($id));
        if ($playlistId === null) {
            $this->redirect('/ytmusic?erro=' . urlencode('Playlist inválida.'));
        }
        $back = '/ytmusic/playlist/' . rawurlencode($playlistId);

        $playlist = null;
        $error = null;
        if (!Youtube::available()) {
            $error = 'yt-dlp não encontrado no sistema. Instale com: pipx install yt-dlp';
        } else {
            try {
                $playlist = Youtube::playlistInfo($playlistId);
            } catch (RuntimeException $e) {
                $error = $e->getMessage();
            }
        }
        if ($playlist === null || $playlist['entries'] === []) {
            $this->redirect($back . '?erro=' . urlencode($error ?? 'Não foi possível carregar essa playlist.'));
        }

        $name = $this->cleanName((string) ($_POST['name'] ?? ''));
        if ($name === '') {
            $name = $this->cleanName((string) $playlist['title']) ?: 'Playlist do YouTube';
        }
        $newId = $this->model->createPlaylistWithTracks($name, $playlist['entries']);
        $this->redirect('/ytmusic/p/' . $newId . '?ok=' . urlencode('Playlist salva na sua biblioteca.'));
    }

    /** GET /ytmusic/playlists — todas as playlists internas + criar nova. */
    public function playlists(): void
    {
        $this->render('ytmusic/playlists', [
            'title' => 'Playlists',
            'playlists' => $this->model->playlistsWithMeta(100),
        ]);
    }

    /** POST /ytmusic/playlists — cria uma playlist vazia. */
    public function createPlaylist(): void
    {
        $name = $this->cleanName((string) ($_POST['name'] ?? ''));
        if ($name === '') {
            $this->redirect('/ytmusic/playlists?erro=' . urlencode('Dê um nome à playlist.'));
        }
        $id = $this->model->createPlaylist($name);
        $this->redirect('/ytmusic/p/' . $id . '?ok=' . urlencode('Playlist criada. Busque músicas e use + para adicionar.'));
    }

    /** GET /ytmusic/p/{id} — playlist interna. */
    public function playlist(string $id): void
    {
        if (!ctype_digit($id)) {
            $this->redirect('/ytmusic/playlists?erro=' . urlencode('Playlist não encontrada.'));
        }
        $playlist = $this->model->playlist((int) $id);
        if (!$playlist) {
            $this->redirect('/ytmusic/playlists?erro=' . urlencode('Playlist não encontrada.'));
        }
        $this->render('ytmusic/local-playlist', [
            'title' => $playlist['name'],
            'playlist' => $playlist,
            'tracks' => $this->model->playlistItems((int) $id),
        ]);
    }

    /** POST /ytmusic/p/{id}/rename */
    public function renamePlaylist(string $id): void
    {
        if (!ctype_digit($id) || !$this->model->playlist((int) $id)) {
            $this->redirect('/ytmusic/playlists?erro=' . urlencode('Playlist não encontrada.'));
        }
        $name = $this->cleanName((string) ($_POST['name'] ?? ''));
        if ($name === '') {
            $this->redirect('/ytmusic/p/' . (int) $id . '?erro=' . urlencode('Dê um nome à playlist.'));
        }
        $this->model->renamePlaylist((int) $id, $name);
        $this->redirect('/ytmusic/p/' . (int) $id . '?ok=' . urlencode('Playlist renomeada.'));
    }

    /** POST /ytmusic/p/{id}/delete */
    public function deletePlaylist(string $id): void
    {
        if (ctype_digit($id)) {
            $this->model->deletePlaylist((int) $id);
        }
        $this->redirect('/ytmusic/playlists?ok=' . urlencode('Playlist excluída.'));
    }

    /** GET /ytmusic/likes */
    public function likes(): void
    {
        $this->render('ytmusic/likes', [
            'title' => 'Curtidas',
            'tracks' => $this->model->likes(300),
        ]);
    }

    /** GET /ytmusic/history */
    public function history(): void
    {
        $this->render('ytmusic/history', [
            'title' => 'Histórico',
            'tracks' => $this->model->history(150),
        ]);
    }

    /** POST /ytmusic/history/clear */
    public function clearHistory(): void
    {
        $this->model->clearHistory();
        $this->redirect('/ytmusic/history?ok=' . urlencode('Histórico limpo.'));
    }

    // =========================================================
    // API JSON (usada pelo player/JS)
    // =========================================================

    /** POST /ytmusic/api/like — alterna curtida e devolve {ok, liked}. */
    public function apiLike(): void
    {
        $track = $this->trackFromInput($this->readJsonBody());
        if ($track === null) {
            $this->json(['ok' => false, 'error' => 'Vídeo inválido.'], 422);
        }
        $liked = $this->model->toggleLike($track);
        $this->json(['ok' => true, 'liked' => $liked]);
    }

    /** POST /ytmusic/api/played — registra no histórico quando uma faixa começa. */
    public function apiPlayed(): void
    {
        $track = $this->trackFromInput($this->readJsonBody());
        if ($track === null) {
            $this->json(['ok' => false, 'error' => 'Vídeo inválido.'], 422);
        }
        $this->model->recordPlay($track);
        $this->json(['ok' => true]);
    }

    /** POST /ytmusic/api/playlist/new — cria playlist (e já adiciona uma faixa, se vier). */
    public function apiPlaylistNew(): void
    {
        $in = $this->readJsonBody();
        $name = $this->cleanName((string) ($in['name'] ?? ''));
        if ($name === '') {
            $this->json(['ok' => false, 'error' => 'Dê um nome à playlist.'], 422);
        }
        $id = $this->model->createPlaylist($name);
        $added = false;
        $count = 0;
        if (isset($in['track']) && is_array($in['track'])) {
            $track = $this->trackFromInput($in['track']);
            if ($track !== null) {
                $added = $this->model->addToPlaylist($id, $track);
                $count = 1;
            }
        }
        $this->json(['ok' => true, 'id' => $id, 'name' => $name, 'added' => $added, 'count' => $count]);
    }

    /** POST /ytmusic/api/playlist/{id}/add */
    public function apiPlaylistAdd(string $id): void
    {
        $playlist = ctype_digit($id) ? $this->model->playlist((int) $id) : null;
        if (!$playlist) {
            $this->json(['ok' => false, 'error' => 'Playlist não encontrada.'], 404);
        }
        $track = $this->trackFromInput($this->readJsonBody());
        if ($track === null) {
            $this->json(['ok' => false, 'error' => 'Vídeo inválido.'], 422);
        }
        $added = $this->model->addToPlaylist((int) $id, $track);
        $this->json([
            'ok' => true,
            'added' => $added,
            'name' => $playlist['name'],
            'count' => $this->model->playlistItemCount((int) $id),
        ]);
    }

    /** POST /ytmusic/api/playlist/{id}/remove */
    public function apiPlaylistRemove(string $id): void
    {
        $playlist = ctype_digit($id) ? $this->model->playlist((int) $id) : null;
        if (!$playlist) {
            $this->json(['ok' => false, 'error' => 'Playlist não encontrada.'], 404);
        }
        $in = $this->readJsonBody();
        $videoId = trim((string) ($in['video_id'] ?? $in['id'] ?? ''));
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId) !== 1) {
            $this->json(['ok' => false, 'error' => 'Vídeo inválido.'], 422);
        }
        $this->model->removeFromPlaylist((int) $id, $videoId);
        $this->json(['ok' => true, 'count' => $this->model->playlistItemCount((int) $id)]);
    }

    /** POST /ytmusic/api/queue-playlist — salva a fila atual como playlist interna. */
    public function apiQueuePlaylist(): void
    {
        $in = $this->readJsonBody();
        $name = $this->cleanName((string) ($in['name'] ?? ''));
        if ($name === '') {
            $this->json(['ok' => false, 'error' => 'Dê um nome à playlist.'], 422);
        }
        $rawTracks = is_array($in['tracks'] ?? null) ? $in['tracks'] : [];
        $tracks = [];
        foreach (array_slice($rawTracks, 0, 300) as $raw) {
            if (!is_array($raw)) {
                continue;
            }
            $track = $this->trackFromInput($raw);
            if ($track !== null) {
                $tracks[] = $track;
            }
        }
        if ($tracks === []) {
            $this->json(['ok' => false, 'error' => 'A fila está vazia.'], 422);
        }
        $id = $this->model->createPlaylistWithTracks($name, $tracks);
        $this->json([
            'ok' => true,
            'id' => $id,
            'name' => $name,
            'count' => $this->model->playlistItemCount($id),
        ]);
    }

    /** GET /ytmusic/api/radio/{id} — mix/relacionados para continuar tocando. */
    public function apiRadio(string $id): void
    {
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1) {
            $this->json(['ok' => false, 'tracks' => [], 'error' => 'Vídeo inválido.'], 422);
        }
        if (!Youtube::available()) {
            $this->json(['ok' => false, 'tracks' => [], 'error' => 'yt-dlp não encontrado no sistema.'], 503);
        }
        $tracks = array_values(array_filter(
            $this->mixFor($id),
            fn(array $t): bool => $t['id'] !== $id
        ));
        $this->json(['ok' => true, 'tracks' => $tracks]);
    }

    // =========================================================
    // Helpers
    // =========================================================

    /** Mix do vídeo com cache de 6h (busca via yt-dlp e guarda metadados). */
    private function mixFor(string $videoId, int $limit = self::MIX_LIMIT): array
    {
        $cached = $this->model->mixCache($videoId);
        if ($cached !== null) {
            return $cached;
        }
        if (!Youtube::available()) {
            return [];
        }
        try {
            $tracks = Youtube::mix($videoId, $limit);
        } catch (RuntimeException) {
            return [];
        }
        if ($tracks === []) {
            return [];
        }
        foreach ($tracks as $track) {
            $this->model->remember($track);
        }
        $this->model->saveMix($videoId, $tracks);
        return $tracks;
    }

    /** Renderiza a view: só o conteúdo em navegações parciais, ou o layout completo. */
    private function render(string $template, array $data): void
    {
        $data['likedIds'] = $data['likedIds'] ?? $this->model->likedMap();
        $base = dirname(__DIR__);

        if (($_SERVER['HTTP_X_YTM_PARTIAL'] ?? '') === '1') {
            header('X-YTM-Title: ' . rawurlencode((string) ($data['title'] ?? 'YouTube Music')));
            extract($data, EXTR_SKIP);
            require $base . '/Views/' . $template . '.php';
            return;
        }

        $layout = [
            'ytmPlaylists' => $this->model->playlists(),
            'ytmLikedCount' => $this->model->likesCount(),
            'ytmLikedIds' => array_keys($data['likedIds']),
            'ytmCurrentPath' => (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/ytmusic', PHP_URL_PATH) ?: '/ytmusic'),
            'appSettings' => (new \Wagner\ProjetoC\Models\Setting())->all(),
        ];
        extract($data + $layout, EXTR_SKIP);

        ob_start();
        require $base . '/Views/' . $template . '.php';
        $content = ob_get_clean();
        require $base . '/Views/layouts/ytmusic.php';
    }

    /** Lê o corpo JSON da requisição (ou POST comum como fallback). */
    private function readJsonBody(): array
    {
        $raw = (string) file_get_contents('php://input');
        if ($raw !== '') {
            $data = json_decode($raw, true);
            if (is_array($data)) {
                return $data;
            }
        }
        return $_POST;
    }

    /** Normaliza uma faixa vinda do JS (JSON) e valida o ID do vídeo. */
    private function trackFromInput(array $in): ?array
    {
        $id = trim((string) ($in['id'] ?? $in['video_id'] ?? ''));
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1) {
            return null;
        }
        return [
            'id' => $id,
            'title' => $this->clip(trim((string) ($in['title'] ?? '')), 300) ?: 'Sem título',
            'artist' => $this->clip(trim((string) ($in['artist'] ?? '')), 200),
            'duration' => max(0, min(86400, (int) ($in['duration'] ?? 0))),
            'thumbnail' => $this->clip(trim((string) ($in['thumbnail'] ?? '')), 500),
            'views' => max(0, (int) ($in['views'] ?? 0)),
        ];
    }

    private function clip(string $value, int $max): string
    {
        return mb_substr($value, 0, $max);
    }

    private function cleanName(string $name): string
    {
        $name = preg_replace('/\s+/u', ' ', trim($name)) ?? '';
        return $this->clip($name, 80);
    }

    private function json(array $data, int $status = 200): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
}
