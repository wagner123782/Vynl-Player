<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Controllers;

use Wagner\ProjetoC\Core\Controller;
use Wagner\ProjetoC\Models\Setting;

final class SettingsController extends Controller
{
    private const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp'];
    private const FLOAT_EXT = ['gif', 'png', 'webp', 'jpg', 'jpeg'];
    private const MAX_IMAGE = 10 * 1024 * 1024;

    public function __construct()
    {
        require_once dirname(__DIR__) . '/Support/themes.php';
        require_once dirname(__DIR__) . '/Support/floats.php';
    }

    private function publicDir(string $sub = ''): string
    {
        $base = dirname(__DIR__, 2) . '/public';
        return $sub === '' ? $base : $base . '/' . trim($sub, '/');
    }

    private static function iniBytes(string $value): int
    {
        $value = trim($value);
        if ($value === '') {
            return 0;
        }
        $unit = strtolower(substr($value, -1));
        $number = (int) $value;
        return match ($unit) {
            'g' => $number * 1073741824,
            'm' => $number * 1048576,
            'k' => $number * 1024,
            default => $number,
        };
    }

    public static function maxImageBytes(): int
    {
        $limits = [self::MAX_IMAGE];
        $upload = self::iniBytes((string) ini_get('upload_max_filesize'));
        $post = self::iniBytes((string) ini_get('post_max_size'));
        if ($upload > 0) {
            $limits[] = $upload;
        }
        if ($post > 0) {
            $limits[] = $post;
        }

        return min($limits);
    }

    public static function maxImageMb(): int
    {
        return max(1, (int) round(self::maxImageBytes() / 1048576));
    }

    /** GET /settings */
    public function index(): void
    {
        $settings = (new Setting())->all();
        $this->view('settings/index', [
            'title' => 'Configurações',
            'settings' => $settings,
            'maxImageMb' => self::maxImageMb(),
        ]);
    }

    /** POST /settings/theme — salva o tema escolhido (AJAX do seletor). */
    public function theme(): void
    {
        $raw = (string) file_get_contents('php://input');
        $data = json_decode($raw, true);
        if (!is_array($data)) {
            $data = $_POST;
        }
        $theme = vynl_valid_theme((string) ($data['theme'] ?? ''));
        $requested = (string) ($data['theme'] ?? '');
        if ($requested === '' || $theme !== $requested) {
            http_response_code(422);
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['ok' => false, 'erro' => 'Tema inválido.']);
            return;
        }

        (new Setting())->set('theme', $theme);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => true, 'theme' => $theme]);
    }

    /** POST /settings/background — envia/atualiza a foto de fundo e o véu. */
    public function background(): void
    {
        $model = new Setting();

        $rawVeil = $_POST['background_veil'] ?? $model->get('background_veil', '55');
        $veil = max(0, min(90, (int) $rawVeil));

        $file = $_FILES['background'] ?? null;
        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            $model->set('background_veil', (string) $veil);
            $this->redirect('/settings?ok=' . urlencode('Ajustes do fundo salvos.'));
        }

        $error = $this->validateImage($file);
        if ($error !== null) {
            $this->redirect('/settings?erro=' . urlencode($error));
        }

        $ext = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
        $name = 'bg-' . bin2hex(random_bytes(5)) . '.' . $ext;
        $dir = $this->publicDir('backgrounds');
        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            $this->redirect('/settings?erro=' . urlencode('Não foi possível criar a pasta de backgrounds.'));
        }
        if (!move_uploaded_file((string) $file['tmp_name'], $dir . '/' . $name)) {
            $this->redirect('/settings?erro=' . urlencode('Não foi possível salvar a imagem.'));
        }

        $previous = $model->get('background');
        $model->set('background', 'backgrounds/' . $name);
        $model->set('background_veil', (string) $veil);
        $this->deletePublicFile($previous, 'backgrounds');

        $this->redirect('/settings?ok=' . urlencode('Foto de fundo atualizada.'));
    }

    /** POST /settings/background/remove */
    public function removeBackground(): void
    {
        $model = new Setting();
        $previous = $model->get('background');
        $model->set('background', '');
        $this->deletePublicFile($previous, 'backgrounds');

        $this->redirect('/settings?ok=' . urlencode('Foto de fundo removida.'));
    }

    /** POST /settings/floats — salva personagens, quantidade e velocidade dos flutuantes. */
    public function floats(): void
    {
        $model = new Setting();

        $rawChars = $_POST['float_chars'] ?? [];
        $allowedChars = vynl_float_characters();
        $chars = [];
        if (is_array($rawChars)) {
            foreach ($rawChars as $char) {
                if (is_string($char) && in_array($char, $allowedChars, true) && !in_array($char, $chars, true)) {
                    $chars[] = $char;
                }
            }
        }

        $count = max(3, min(24, (int) ($_POST['float_count'] ?? 10)));
        $speed = (string) ($_POST['float_speed'] ?? 'normal');
        if (!in_array($speed, ['slow', 'normal', 'fast'], true)) {
            $speed = 'normal';
        }

        $model->set('float_enabled', isset($_POST['float_enabled']) ? '1' : '0');
        $model->set('float_chars', json_encode($chars, JSON_UNESCAPED_UNICODE));
        $model->set('float_count', (string) $count);
        $model->set('float_speed', $speed);

        $this->redirect('/settings?ok=' . urlencode('Flutuantes atualizados.'));
    }

    /** POST /settings/floats/gifs — envia GIFs/imagens para flutuar. */
    public function uploadFloats(): void
    {
        $model = new Setting();
        $current = json_decode($model->get('float_gifs', '[]'), true);
        $list = is_array($current) ? array_values(array_filter($current, 'is_string')) : [];

        $files = $this->normalizeFiles($_FILES['float_gifs'] ?? null);
        if ($files === []) {
            $this->redirect('/settings?erro=' . urlencode('Selecione pelo menos um arquivo.'));
        }
        $maxGifs = vynl_float_max_gifs();
        if (count($list) + count($files) > $maxGifs) {
            $this->redirect('/settings?erro=' . urlencode('Limite de ' . $maxGifs . ' GIFs atingido. Remova alguns antes de enviar mais.'));
        }

        foreach ($files as $file) {
            $error = $this->validateImage($file, self::FLOAT_EXT);
            if ($error !== null) {
                $this->redirect('/settings?erro=' . urlencode($error));
            }
        }

        $dir = $this->publicDir('floats');
        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            $this->redirect('/settings?erro=' . urlencode('Não foi possível criar a pasta de flutuantes.'));
        }

        foreach ($files as $file) {
            $ext = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
            $name = 'float-' . bin2hex(random_bytes(5)) . '.' . $ext;
            if (!move_uploaded_file((string) $file['tmp_name'], $dir . '/' . $name)) {
                $this->redirect('/settings?erro=' . urlencode('Não foi possível salvar o arquivo.'));
            }
            $list[] = 'floats/' . $name;
        }

        $model->set('float_gifs', json_encode($list, JSON_UNESCAPED_SLASHES));

        $this->redirect('/settings?ok=' . urlencode('GIFs dos flutuantes atualizados.'));
    }

    /** POST /settings/floats/gifs/remove — remove um GIF dos flutuantes. */
    public function removeFloatGif(): void
    {
        $model = new Setting();
        $gif = ltrim((string) ($_POST['gif'] ?? ''), '/');
        $current = json_decode($model->get('float_gifs', '[]'), true);
        $list = is_array($current) ? array_values(array_filter($current, 'is_string')) : [];
        $list = array_values(array_filter($list, static fn(string $item): bool => $item !== $gif));
        $model->set('float_gifs', json_encode($list, JSON_UNESCAPED_SLASHES));
        $this->deletePublicFile($gif, 'floats');

        $this->redirect('/settings?ok=' . urlencode('GIF removido.'));
    }

    /** @return list<array{name: string, type: string, tmp_name: string, error: int, size: int}> */
    private function normalizeFiles(?array $upload): array
    {
        if (!$upload || !isset($upload['name'])) {
            return [];
        }
        if (!is_array($upload['name'])) {
            $single = [
                'name' => (string) $upload['name'],
                'type' => (string) ($upload['type'] ?? ''),
                'tmp_name' => (string) ($upload['tmp_name'] ?? ''),
                'error' => (int) ($upload['error'] ?? UPLOAD_ERR_NO_FILE),
                'size' => (int) ($upload['size'] ?? 0),
            ];

            return $single['error'] === UPLOAD_ERR_NO_FILE ? [] : [$single];
        }

        $files = [];
        foreach ($upload['name'] as $i => $name) {
            $error = (int) ($upload['error'][$i] ?? UPLOAD_ERR_NO_FILE);
            if ($error === UPLOAD_ERR_NO_FILE) {
                continue;
            }
            $files[] = [
                'name' => (string) $name,
                'type' => (string) ($upload['type'][$i] ?? ''),
                'tmp_name' => (string) ($upload['tmp_name'][$i] ?? ''),
                'error' => $error,
                'size' => (int) ($upload['size'][$i] ?? 0),
            ];
        }

        return $files;
    }

    /** @param list<string> $allowedExt */
    private function validateImage(array $file, array $allowedExt = self::IMAGE_EXT): ?string
    {
        $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
            return 'Imagem muito grande (máx. ' . self::maxImageMb() . ' MB).';
        }
        if ($error !== UPLOAD_ERR_OK) {
            return 'Erro no envio (código ' . $error . ').';
        }
        $ext = strtolower(pathinfo((string) ($file['name'] ?? ''), PATHINFO_EXTENSION));
        if (!in_array($ext, $allowedExt, true)) {
            return 'Formato não permitido. Use: ' . implode(', ', $allowedExt) . '.';
        }
        if ((int) ($file['size'] ?? 0) > self::maxImageBytes()) {
            return 'Imagem muito grande (máx. ' . self::maxImageMb() . ' MB).';
        }
        $tmp = (string) ($file['tmp_name'] ?? '');
        if ($tmp === '' || @getimagesize($tmp) === false) {
            return 'O arquivo enviado não parece ser uma imagem válida.';
        }

        return null;
    }

    private function deletePublicFile(string $relative, string $folder): void
    {
        $relative = ltrim($relative, '/');
        if (!str_starts_with($relative, $folder . '/')) {
            return;
        }
        $dir = realpath($this->publicDir($folder));
        $abs = realpath($this->publicDir() . '/' . $relative);
        if ($dir !== false && $abs !== false && str_starts_with($abs, $dir . DIRECTORY_SEPARATOR) && is_file($abs)) {
            @unlink($abs);
        }
    }
}
