<?php
declare(strict_types=1);
namespace Wagner\ProjetoC\Controllers;

use Wagner\ProjetoC\Core\Controller;
use Wagner\ProjetoC\Models\Music;

final class HomeController extends Controller
{
    /** GET / — biblioteca pessoal (com busca/gênero/favoritas via query string). */
    public function index(): void
    {
        $model = new Music();
        $this->view('home', [
            'title' => 'Minhas Músicas',
            'musics' => $model->all([
                'q' => trim($_GET['q'] ?? ''),
                'genre' => trim($_GET['genre'] ?? ''),
                'fav' => !empty($_GET['fav']),
            ]),
            'stats' => $model->stats(),
            'filter' => ['q' => $_GET['q'] ?? '', 'genre' => $_GET['genre'] ?? '', 'fav' => !empty($_GET['fav'])],
        ]);
    }
}
