<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Controllers;

use RuntimeException;
use Wagner\ProjetoC\Core\Controller;
use Wagner\ProjetoC\Models\Music;
use Wagner\ProjetoC\Services\Metadata;
use Wagner\ProjetoC\Services\Youtube;

final class YoutubeController extends Controller
{
    /** GET /youtube?q=...&playlist=... — busca, link colado ou playlist carregada. */
    public function index(): void
    {
        $q = trim((string) ($_GET['q'] ?? ''));
        $results = [];
        $error = null;
        $playlist = null;

        // Playlist: campo próprio (?playlist=) ou link de playlist colado na busca (sem v=).
        $playlistSource = trim((string) ($_GET['playlist'] ?? ''));
        if ($playlistSource === '' && $q !== ''
            && Youtube::extractPlaylistId($q) !== null
            && Youtube::extractVideoId($q) === null) {
            $playlistSource = $q;
        }

        if (!Youtube::available()) {
            $error = 'yt-dlp não encontrado no sistema. Instale com: pipx install yt-dlp';
        } elseif ($playlistSource !== '') {
            try {
                $playlist = Youtube::playlistInfo($playlistSource);
            } catch (RuntimeException) {
                $playlist = null;
            }
            if ($playlist === null) {
                $error = 'Não foi possível carregar essa playlist (link inválido, privada ou indisponível).';
            } else {
                $results = $playlist['entries'];
            }
        } elseif ($q !== '') {
            try {
                $results = Youtube::search($q);
                if ($results === []) {
                    $error = 'Nenhum vídeo encontrado para essa busca.';
                }
            } catch (RuntimeException $e) {
                $error = $e->getMessage();
            }
        }

        $downloaded = (new Music())->knownYoutube();

        $this->view('youtube/index', [
            'title' => 'Buscar no YouTube',
            'q' => $q,
            'results' => $results,
            'downloaded' => $downloaded,
            'error' => $error,
            'ytAvailable' => Youtube::available(),
            'playlist' => $playlist,
            'playlistInput' => $playlistSource,
        ]);
    }

    /** GET /youtube/watch/{id} — assistir ao vídeo aqui (player embutido) e baixar o MP3 da própria tela. */
    public function watch(string $id): void
    {
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $id) !== 1) {
            $this->redirect('/youtube?erro=' . urlencode('Vídeo inválido.'));
        }

        $info = null;
        $error = null;
        if (!Youtube::available()) {
            $error = 'yt-dlp não encontrado no sistema. Instale com: pipx install yt-dlp';
        } else {
            try {
                $info = Youtube::info($id);
            } catch (RuntimeException) {
                $info = null;
            }
            if ($info === null) {
                $error = 'Não foi possível carregar os dados deste vídeo (pode estar indisponível no YouTube). O player abaixo ainda pode funcionar.';
            }
        }

        $video = $info ?? [
            'id' => $id,
            'title' => 'Vídeo do YouTube',
            'artist' => '',
            'duration' => 0,
            'views' => 0,
            'thumbnail' => Youtube::thumbnailUrl($id),
            'url' => Youtube::watchUrl($id),
            'description' => '',
            'likes' => 0,
        ];

        // "A seguir": busca parecida (artista + título), sem o vídeo atual.
        $related = [];
        if ($info !== null) {
            $term = trim($video['artist'] . ' ' . $video['title']);
            try {
                foreach (Youtube::search($term, 12) as $candidate) {
                    if ($candidate['id'] !== $id) {
                        $related[] = $candidate;
                    }
                    if (count($related) >= 8) {
                        break;
                    }
                }
            } catch (RuntimeException) {
                $related = [];
            }
        }

        $this->view('youtube/watch', [
            'title' => $video['title'],
            'video' => $video,
            'related' => $related,
            'downloaded' => (new Music())->knownYoutube(),
            'error' => $error,
            'q' => trim((string) ($_GET['q'] ?? '')),
            'autoplay' => !empty($_GET['autoplay']),
        ]);
    }

    /** POST /youtube/download — baixa o MP3 para public/musics/ e cadastra na biblioteca. */
    public function download(): void
    {
        @set_time_limit(600);
        $videoId = trim((string) ($_POST['video_id'] ?? ''));
        $returnQ = trim((string) ($_POST['q'] ?? ''));

        // Volta para a tela de assistir se o download veio de lá; senão, para a busca/playlist.
        $returnTo = trim((string) ($_POST['return'] ?? ''));
        $safeWatch = preg_match('#^/youtube/watch/[A-Za-z0-9_-]{11}(\?.*)?$#', $returnTo) === 1
            && !str_contains($returnTo, '//') && !str_contains($returnTo, '\\');
        $playlistId = Youtube::extractPlaylistId(trim((string) ($_POST['playlist'] ?? '')));
        if ($safeWatch) {
            $back = $returnTo;
        } elseif ($playlistId !== null) {
            $back = '/youtube?playlist=' . urlencode($playlistId);
        } else {
            $back = '/youtube' . ($returnQ !== '' ? '?q=' . urlencode($returnQ) : '');
        }
        $sep = str_contains($back, '?') ? '&' : '?';

        if (preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId) !== 1) {
            $this->redirect($back . $sep . 'erro=' . urlencode('Vídeo inválido.'));
        }

        $model = new Music();
        $existing = $model->findByYoutubeId($videoId);
        if ($existing) {
            $this->redirect('/music/' . (int) $existing['id'] . '?ok=' . urlencode('Esse vídeo já está na sua biblioteca.'));
        }

        try {
            $id = $this->downloadOne(
                $videoId,
                trim((string) ($_POST['title'] ?? '')),
                trim((string) ($_POST['artist'] ?? ''))
            );
        } catch (RuntimeException $e) {
            $this->redirect($back . $sep . 'erro=' . urlencode($e->getMessage()));
        }

        $this->redirect('/music/' . $id . '?ok=' . urlencode('Música baixada do YouTube! Confira os dados abaixo.'));
    }

    /** POST /youtube/download-playlist — baixa as faixas da playlist (pula as já baixadas). */
    public function downloadPlaylist(): void
    {
        @set_time_limit(0);
        $playlistId = Youtube::extractPlaylistId(trim((string) ($_POST['playlist_id'] ?? '')));
        $back = '/youtube' . ($playlistId !== null ? '?playlist=' . urlencode($playlistId) : '');
        if ($playlistId === null) {
            $this->redirect('/youtube?erro=' . urlencode('Playlist inválida.'));
        }

        try {
            $playlist = Youtube::playlistInfo($playlistId);
        } catch (RuntimeException) {
            $playlist = null;
        }
        if ($playlist === null || $playlist['entries'] === []) {
            $this->redirect($back . '&erro=' . urlencode('Não foi possível carregar essa playlist.'));
        }

        $limit = (int) ($_POST['limit'] ?? 0);
        $entries = $limit > 0 ? array_slice($playlist['entries'], 0, $limit) : $playlist['entries'];

        $model = new Music();
        $ok = 0;
        $skipped = 0;
        $failed = 0;
        $firstError = '';
        foreach ($entries as $entry) {
            if ($model->findByYoutubeId((string) $entry['id'])) {
                $skipped++;
                continue;
            }
            try {
                // Album = nome da playlist, para achar as faixas depois na biblioteca.
                $this->downloadOne((string) $entry['id'], (string) $entry['title'], (string) $entry['artist'], (string) $playlist['title']);
                $ok++;
            } catch (RuntimeException $e) {
                $failed++;
                $firstError = $firstError !== '' ? $firstError : $e->getMessage();
            }
        }

        if ($ok === 0 && $skipped === 0) {
            $this->redirect($back . '&erro=' . urlencode('Nenhuma faixa baixou. ' . $firstError));
        }
        $parts = [];
        if ($ok > 0) {
            $parts[] = $ok . ' baixada(s)';
        }
        if ($skipped > 0) {
            $parts[] = $skipped . ' já estava(m) na biblioteca';
        }
        if ($failed > 0) {
            $parts[] = $failed . ' falharam';
        }
        $this->redirect('/?ok=' . urlencode('Playlist “' . $playlist['title'] . '”: ' . implode(', ', $parts) . '.'));
    }

    /**
     * Baixa um vídeo (MP3 + cadastro + capa) e retorna o id da música criada.
     * @throws RuntimeException se o download falhar
     */
    private function downloadOne(string $videoId, string $postedTitle, string $postedArtist, string $album = ''): int
    {
        $model = new Music();

        // Metadados da busca (fallback) + dados atuais do vídeo, se disponíveis.
        $info = null;
        try {
            $info = Youtube::info($videoId);
        } catch (RuntimeException) {
            $info = null;
        }
        $title = $info['title'] ?? ($postedTitle !== '' ? $postedTitle : 'Vídeo do YouTube');
        $artist = $info['artist'] ?? $postedArtist;

        $musicsDir = dirname(__DIR__, 2) . '/public/musics';
        $coversDir = dirname(__DIR__, 2) . '/public/covers';
        $label = $title;
        if ($artist !== '' && stripos($title, $artist . ' - ') !== 0) {
            $label = $artist . ' - ' . $title;
        }
        $baseName = Metadata::slugify($label) . '-' . $videoId;

        $file = Youtube::download($videoId, $musicsDir, $baseName);

        [$titleF, $artistF] = $this->cleanTitleArtist($file, $title, $artist);
        $meta = Metadata::read($file);

        $id = $model->create([
            'title' => $titleF !== '' ? $titleF : $meta['title'],
            'artist' => $artistF !== '' ? $artistF : $meta['artist'],
            'album' => $album !== '' ? $album : $meta['album'],
            'genre' => '',
            'file_path' => 'musics/' . basename($file),
            'original_name' => basename($file),
            'cover' => '',
            'duration' => $meta['duration'] ?: ($info['duration'] ?? 0),
            'youtube_id' => $videoId,
        ]);

        // Capa: embutida no MP3 (yt-dlp --embed-thumbnail) ou miniatura do vídeo.
        $coverRel = '';
        $coverAbs = $coversDir . '/capa-' . $id . '.jpg';
        if (Metadata::extractCover($file, $coverAbs) !== '') {
            $coverRel = 'covers/capa-' . $id . '.jpg';
        } elseif (Youtube::downloadThumbnail($videoId, $coverAbs) !== '') {
            $coverRel = 'covers/capa-' . $id . '.jpg';
        }
        if ($coverRel !== '') {
            $m = $model->find($id);
            if ($m) {
                $m['cover'] = $coverRel;
                $model->update($id, $m);
            }
        }

        return $id;
    }

    /**
     * Título/artista finais: tags do MP3 quando vieram do próprio vídeo;
     * se o título vier como "Artista - Título (Official Video)", separa e limpa o sufixo.
     * @return array{0:string,1:string}
     */
    private function cleanTitleArtist(string $file, string $fallbackTitle, string $fallbackArtist): array
    {
        $meta = Metadata::read($file);
        $title = $meta['title'] !== '' ? $meta['title'] : $fallbackTitle;
        $artist = $meta['artist'] !== '' ? $meta['artist'] : $fallbackArtist;

        // Remove sufixos repetidos: "... (Official Video) (4K Remaster)" -> "..."
        $suffix = '/\s*[\(\[]\s*(official\s*(music\s*)?video|official\s*audio|music\s*video|lyrics?|hd|4k|remaster(ed)?)\b[^)\]]*[\)\]]\s*$/i';
        for ($i = 0; $i < 3; $i++) {
            $cleaned = trim((string) preg_replace($suffix, '', $title));
            if ($cleaned === $title || $cleaned === '') {
                break;
            }
            $title = $cleaned;
        }

        if ($artist === '' && str_contains($title, ' - ')) {
            [$left, $right] = explode(' - ', $title, 2);
            if (trim($left) !== '' && trim($right) !== '') {
                $artist = trim($left);
                $title = trim($right);
            }
        }
        return [$title, $artist];
    }
}
