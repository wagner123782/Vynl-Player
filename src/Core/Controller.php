<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Core;

abstract class Controller
{
    /** Renderiza uma View dentro do layout principal (sidebar + player). */
    protected function view(string $template, array $data = []): void
    {
        $base = dirname(__DIR__);
        $genres = (new \Wagner\ProjetoC\Models\Music())->genres();
        extract($data, EXTR_SKIP);
        ob_start();
        require $base . '/Views/' . $template . '.php';
        $content = ob_get_clean();
        $appSettings = (new \Wagner\ProjetoC\Models\Setting())->all();
        require $base . '/Views/layouts/app.php';
    }

    protected function redirect(string $to): void
    {
        header('Location: ' . $to);
        exit;
    }
}
