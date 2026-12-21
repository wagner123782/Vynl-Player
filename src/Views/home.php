<?php
$h = intdiv($stats['duration'], 3600);
$m = intdiv($stats['duration'] % 3600, 60);
$fav = !empty($filter['fav']);
$q = trim((string) ($filter['q'] ?? ''));
$genre = trim((string) ($filter['genre'] ?? ''));
$hasFilter = $q !== '' || $genre !== '' || $fav;
$params = array_filter([
    'q' => $q,
    'genre' => $genre,
    'fav' => $fav ? '1' : '',
], fn($v) => $v !== '');
$url = function (array $changes) use ($params): string {
    $p = array_filter(array_merge($params, $changes), fn($v) => $v !== '' && $v !== null);
    return '/' . ($p ? '?' . http_build_query($p) : '');
};
$results = count($musics);
?>
<div class="page-head">
  <div>
    <h1>Biblioteca</h1>
    <p class="sub">
      <?= $stats['total'] ?> <?= $stats['total'] === 1 ? 'música' : 'músicas' ?>
      · <?= $h > 0 ? $h . 'h ' : '' ?><?= str_pad((string) $m, 2, '0', STR_PAD_LEFT) ?>min de áudio
      · <?= $stats['favorites'] ?> <?= $stats['favorites'] === 1 ? 'favorita' : 'favoritas' ?>
    </p>
  </div>
</div>

<div class="chips">
  <a class="chip <?= !$fav ? 'is-active' : '' ?>" href="<?= htmlspecialchars($url(['fav' => ''])) ?>">Todas</a>
  <a class="chip <?= $fav ? 'is-active' : '' ?>" href="<?= htmlspecialchars($url(['fav' => '1'])) ?>"><?= icon('heart', 13) ?> Favoritas</a>
  <?php if ($q !== ''): ?>
    <a class="chip chip-filter" href="<?= htmlspecialchars($url(['q' => ''])) ?>" title="Remover busca">
      “<?= htmlspecialchars($q) ?>” <?= icon('x', 13) ?>
    </a>
  <?php endif; ?>
  <?php if ($genre !== ''): ?>
    <a class="chip chip-filter" href="<?= htmlspecialchars($url(['genre' => ''])) ?>" title="Remover gênero">
      <?= htmlspecialchars($genre) ?> <?= icon('x', 13) ?>
    </a>
  <?php endif; ?>
  <?php if ($hasFilter): ?>
    <a class="chip-clear" href="/">Limpar filtros</a>
    <span class="chip-count"><?= $results ?> <?= $results === 1 ? 'resultado' : 'resultados' ?></span>
  <?php endif; ?>
</div>

<?php if ($stats['total'] === 0): ?>
  <div class="empty">
    <span class="empty-icon"><?= icon('music', 24) ?></span>
    <h2>Sua biblioteca está vazia</h2>
    <p>Envie suas primeiras músicas ou copie arquivos para <code>public/musics/</code> e clique em <strong>Sincronizar pasta</strong> na barra lateral.</p>
    <a class="btn" href="/upload"><?= icon('upload', 16) ?> Enviar música</a>
    <a class="btn-ghost" href="/youtube"><?= icon('download', 16) ?> Baixar do YouTube</a>
  </div>
<?php elseif (!$musics): ?>
  <div class="empty">
    <span class="empty-icon"><?= icon('search', 24) ?></span>
    <h2>Nada encontrado</h2>
    <p>Nenhuma música combina com os filtros atuais.</p>
    <a class="btn-ghost" href="/">Limpar filtros</a>
  </div>
<?php else: ?>
  <div class="track-list">
    <div class="track track-head" aria-hidden="true">
      <span></span>
      <span class="col-title">Título</span>
      <span class="col-album">Álbum</span>
      <span class="col-genre">Gênero</span>
      <span class="col-dur">Tempo</span>
      <span></span>
    </div>
    <?php foreach ($musics as $music): ?>
      <?php $mArtist = $music['artist'] !== '' ? $music['artist'] : 'Artista desconhecido'; ?>
      <div class="track"
           data-audio="<?= htmlspecialchars($music['file_path']) ?>"
           data-title="<?= htmlspecialchars($music['title']) ?>"
           data-artist="<?= htmlspecialchars($mArtist) ?>"
           data-cover="<?= $music['cover'] !== '' ? htmlspecialchars($music['cover']) : '' ?>">
        <button class="track-play" type="button" aria-label="Tocar <?= htmlspecialchars($music['title']) ?>">
          <?= icon('play', 17) ?><?= icon('pause', 17) ?>
        </button>
        <div class="track-main">
          <?php if ($music['cover'] !== ''): ?>
            <img class="track-cover" src="/<?= htmlspecialchars($music['cover']) ?>" alt="" loading="lazy">
          <?php else: ?>
            <span class="track-cover track-cover-ph"><?= icon('music', 17) ?></span>
          <?php endif; ?>
          <div class="track-text">
            <span class="track-title"><?= htmlspecialchars($music['title']) ?></span>
            <span class="track-artist"><?= htmlspecialchars($mArtist) ?></span>
          </div>
        </div>
        <span class="track-album col-album"><?= $music['album'] !== '' ? htmlspecialchars($music['album']) : '—' ?></span>
        <span class="track-genre col-genre"><?= $music['genre'] !== '' ? htmlspecialchars($music['genre']) : '—' ?></span>
        <span class="track-duration col-dur"><?= $music['duration'] ? gmdate('i:s', (int) $music['duration']) : '--:--' ?></span>
        <div class="track-actions">
          <form method="post" action="/music/<?= (int) $music['id'] ?>/favorite">
            <input type="hidden" name="return" value="<?= htmlspecialchars($url([])) ?>">
            <button class="icon-btn <?= $music['favorite'] ? 'is-fav' : '' ?>" type="submit"
                    title="<?= $music['favorite'] ? 'Remover das favoritas' : 'Adicionar às favoritas' ?>"
                    aria-label="Favoritar"><?= icon('heart', 16) ?></button>
          </form>
          <a class="icon-btn" href="/music/<?= (int) $music['id'] ?>" title="Editar" aria-label="Editar">
            <?= icon('edit', 16) ?>
          </a>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>
