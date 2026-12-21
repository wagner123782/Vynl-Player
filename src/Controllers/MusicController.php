<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Controllers;

use Wagner\ProjetoC\Core\Controller;
use Wagner\ProjetoC\Models\Music;
use Wagner\ProjetoC\Services\Metadata;

final class MusicController extends Controller
{
    private const AUDIO_EXT = ['mp3', 'wav', 'ogg', 'm4a'];
    private const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp'];
    private const MAX_AUDIO = 100 * 1024 * 1024; // 100 MB
    private const MAX_IMAGE = 5 * 1024 * 1024;   // 5 MB

    private function publicDir(string $sub): string
    {
        return dirname(__DIR__, 2) . '/public/' . $sub;
    }

    public function uploadForm(): void
    {
        $this->view('upload', ['title' => 'Enviar música']);
    }

    /** POST /upload — recebe o arquivo, valida, salva em public/musics/ e cadastra. */
    public function store(): void
    {
        $file = $_FILES['audio'] ?? null;
        $error = $this->validateUpload($file, self::AUDIO_EXT, self::MAX_AUDIO);
        if ($error !== null) {
            $this->redirect('/upload?erro=' . urlencode($error));
        }

        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        $name = Metadata::slugify(pathinfo($file['name'], PATHINFO_FILENAME))
            . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
        $dest = $this->publicDir('musics') . '/' . $name;
        if (!move_uploaded_file($file['tmp_name'], $dest)) {
            $this->redirect('/upload?erro=' . urlencode('Não foi possível salvar o arquivo.'));
        }

        $meta = Metadata::read($dest);
        $data = [
            'title' => trim($_POST['title'] ?? '') ?: $meta['title'],
            'artist' => trim($_POST['artist'] ?? '') ?: $meta['artist'],
            'album' => trim($_POST['album'] ?? '') ?: $meta['album'],
            'genre' => trim($_POST['genre'] ?? '') ?: $meta['genre'],
            'file_path' => 'musics/' . $name,
            'original_name' => $file['name'],
            'cover' => '',
            'duration' => $meta['duration'],
        ];
        $id = (new Music())->create($data);
        $data['cover'] = $this->handleCover($id, $dest);

        if ($data['cover'] !== '') {
            $data['id'] = $id;
            $data['favorite'] = 0;
            (new Music())->update($id, $data);
        }
        $this->redirect('/music/' . $id . '?ok=' . urlencode('Música enviada! Confira os dados abaixo.'));
    }

    /** POST /sync — importa arquivos soltos em public/musics/ que ainda não estão no banco. */
    public function sync(): void
    {
        $model = new Music();
        $known = $model->knownFiles();
        $imported = 0;
        foreach (glob($this->publicDir('musics') . '/*') as $path) {
            if (!is_file($path)) {
                continue;
            }
            $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
            $rel = 'musics/' . basename($path);
            if (!in_array($ext, self::AUDIO_EXT, true) || in_array($rel, $known, true)) {
                continue;
            }
            $meta = Metadata::read($path);
            $id = $model->create([
                'title' => $meta['title'], 'artist' => $meta['artist'], 'album' => $meta['album'],
                'genre' => $meta['genre'], 'file_path' => $rel, 'original_name' => basename($path),
                'cover' => '', 'duration' => $meta['duration'],
            ]);
            $cover = $this->extractCoverFor($id, $path);
            if ($cover !== '') {
                $m = $model->find($id);
                $m['cover'] = $cover;
                $model->update($id, $m);
            }
            $imported++;
        }
        $this->redirect('/?ok=' . urlencode($imported . ' música(s) importada(s) da pasta.'));
    }

    /** GET /music/{id} — tela de detalhes/edição. */
    public function show(string $id): void
    {
        $music = (new Music())->find((int) $id);
        if (!$music) {
            http_response_code(404);
            echo 'Música não encontrada.';
            return;
        }
        $this->view('music/edit', ['title' => $music['title'], 'music' => $music]);
    }

    /** POST /music/{id}/update */
    public function update(string $id): void
    {
        $model = new Music();
        $music = $model->find((int) $id);
        if (!$music) {
            $this->redirect('/');
        }
        $music['title'] = trim($_POST['title'] ?? '') ?: $music['title'];
        $music['artist'] = trim($_POST['artist'] ?? '');
        $music['album'] = trim($_POST['album'] ?? '');
        $music['genre'] = trim($_POST['genre'] ?? '');
        $music['favorite'] = isset($_POST['favorite']) ? 1 : 0;

        $coverUpload = $_FILES['cover'] ?? null;
        if ($coverUpload && ($coverUpload['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            $error = $this->validateUpload($coverUpload, self::IMAGE_EXT, self::MAX_IMAGE);
            if ($error !== null) {
                $this->redirect('/music/' . $id . '?erro=' . urlencode($error));
            }
            $ext = strtolower(pathinfo($coverUpload['name'], PATHINFO_EXTENSION));
            $name = 'capa-' . $id . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
            if (move_uploaded_file($coverUpload['tmp_name'], $this->publicDir('covers') . '/' . $name)) {
                $music['cover'] = 'covers/' . $name;
            }
        }
        $model->update((int) $id, $music);
        $this->redirect('/music/' . $id . '?ok=' . urlencode('Dados salvos.'));
    }

    /** POST /music/{id}/favorite */
    public function favorite(string $id): void
    {
        (new Music())->toggleFavorite((int) $id);
        $back = (string) ($_POST['return'] ?? '/');
        $safe = str_starts_with($back, '/') && !str_starts_with($back, '//') && !str_contains($back, '\\');
        $this->redirect($safe ? $back : '/');
    }

    /** POST /music/{id}/delete — apaga o cadastro e os arquivos (áudio + capa). */
    public function destroy(string $id): void
    {
        $model = new Music();
        $music = $model->find((int) $id);
        if ($music) {
            foreach ([$music['file_path'], $music['cover']] as $rel) {
                if ($rel !== '') {
                    $abs = $this->publicDir('') . '/' . $rel;
                    if (is_file($abs)) {
                        unlink($abs);
                    }
                }
            }
            $model->delete((int) $id);
        }
        $this->redirect('/?ok=' . urlencode('Música excluída.'));
    }

    /** Capa enviada pelo formulário ou capa embutida no áudio. Retorna 'covers/...' ou ''. */
    private function handleCover(int $id, string $audioAbs): string
    {
        $cover = $_FILES['cover'] ?? null;
        if ($cover && ($cover['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_OK) {
            if ($this->validateUpload($cover, self::IMAGE_EXT, self::MAX_IMAGE) === null) {
                $ext = strtolower(pathinfo($cover['name'], PATHINFO_EXTENSION));
                $name = 'capa-' . $id . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
                if (move_uploaded_file($cover['tmp_name'], $this->publicDir('covers') . '/' . $name)) {
                    return 'covers/' . $name;
                }
            }
        }
        return $this->extractCoverFor($id, $audioAbs);
    }

    private function extractCoverFor(int $id, string $audioAbs): string
    {
        $dest = $this->publicDir('covers') . '/capa-' . $id . '.jpg';
        return Metadata::extractCover($audioAbs, $dest) !== '' ? 'covers/capa-' . $id . '.jpg' : '';
    }

    private function validateUpload(?array $file, array $allowedExt, int $maxBytes): ?string
    {
        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            return 'Selecione um arquivo.';
        }
        if ($file['error'] !== UPLOAD_ERR_OK) {
            return 'Erro no envio (código ' . $file['error'] . ').';
        }
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, $allowedExt, true)) {
            return 'Formato não permitido. Use: ' . implode(', ', $allowedExt) . '.';
        }
        if ($file['size'] > $maxBytes) {
            return 'Arquivo muito grande (máx. ' . round($maxBytes / 1048576) . ' MB).';
        }
        return null;
    }
}
