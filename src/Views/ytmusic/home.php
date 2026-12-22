<?php
require_once __DIR__ . '/_helpers.php';

$hour = (int) date('G');
$greeting = $hour < 12 ? 'Bom dia' : ($hour < 18 ? 'Boa tarde' : 'Boa noite');
$quick = ['Rock clássico', 'Pop internacional', 'MPB', 'Hip-hop', 'Eletrônica', 'Indie', 'Sertanejo', 'Metal'];
$seed = $history[0] ?? null;
$hasAnything = $history || $likes || $playlists;
?>
<div class="ytm-hero">
  <h1><?= $greeting ?></h1>
  <p class="sub">O que você quer ouvir? Pesquise no YouTube e ouça ou assista aqui mesmo, sem sair do Vynl.</p>

  <form class="ytm-hero-search" method="get" action="/ytmusic/search" data-ytm-search role="search">
    <span class="ytm-hero-search-icon"><?= icon('search', 19) ?></span>
    <input type="search" name="q" placeholder="Busque uma música, artista ou cole um link do YouTube"
           aria-label="Buscar no YouTube Music" autocomplete="off">
    <button class="btn" type="submit"><?= icon('play', 15) ?> Ouvir</button>
  </form>

  <div class="ytm-recent" data-ytm-recent-searches hidden></div>

  <div class="chips ytm-quick-chips">
    <?php foreach ($quick as $term): ?>
      <a class="chip" href="/ytmusic/search?q=<?= urlencode($term) ?>" data-ytm-nav><?= htmlspecialchars($term) ?></a>
    <?php endforeach; ?>
  </div>

  <?php if (!$ytAvailable): ?>
    <div class="flash erro" role="alert" style="cursor:default">
      <?= icon('alert', 16) ?>
      <span>yt-dlp não encontrado no sistema: busca, playlists do YouTube e rádio ficam indisponíveis. Instale com <code>pipx install yt-dlp</code>.</span>
    </div>
  <?php endif; ?>

  <?php if ($seed !== null): ?>
    <div class="ytm-radio-banner">
      <div class="ytm-radio-banner-text">
        <span class="ytm-kicker"><?= icon('radio', 14) ?> Rádio</span>
        <strong>A partir de “<?= htmlspecialchars($seed['title']) ?>”</strong>
        <span>Toca essa e segue com um mix de músicas parecidas.</span>
      </div>
      <button class="btn" type="button" data-ytm-radio-seed
              data-video-id="<?= htmlspecialchars($seed['id']) ?>"
              data-title="<?= htmlspecialchars($seed['title']) ?>"
              data-artist="<?= htmlspecialchars($seed['artist']) ?>"
              data-duration="<?= (int) $seed['duration'] ?>"
              data-thumbnail="<?= htmlspecialchars($seed['thumbnail']) ?>">
        <?= icon('radio', 16) ?> Tocar rádio
      </button>
    </div>
  <?php endif; ?>
</div>

<?php if (!$hasAnything): ?>
  <div class="empty ytm-empty-start">
    <span class="empty-icon"><?= icon('video', 24) ?></span>
    <h2>Seu YouTube Music começa aqui</h2>
    <p>Busque qualquer música ou vídeo, toque na hora e monte playlists. O player fica fixo no rodapé e continua tocando enquanto você navega; no fim da fila, a rádio automática sugere o próximo.</p>
    <div class="ytm-empty-actions">
      <a class="btn" href="/ytmusic/search" data-ytm-nav><?= icon('search', 16) ?> Buscar música</a>
      <a class="btn-ghost" href="/ytmusic/playlists" data-ytm-nav><?= icon('list', 16) ?> Criar playlist</a>
    </div>
  </div>
<?php endif; ?>

<?php if ($playlists): ?>
  <section class="ytm-section">
    <div class="ytm-section-head">
      <h2>Suas playlists</h2>
      <a class="ytm-more" href="/ytmusic/playlists" data-ytm-nav>Ver todas</a>
    </div>
    <div class="ytm-pl-grid">
      <?php foreach ($playlists as $card): ?>
        <?php include __DIR__ . '/_playlist-card.php'; ?>
      <?php endforeach; ?>
      <a class="ytm-pl-card ytm-pl-new" href="/ytmusic/playlists" data-ytm-nav>
        <span class="ytm-pl-new-icon"><?= icon('plus', 26) ?></span>
        <strong>Nova playlist</strong>
        <span>Crie e adicione músicas</span>
      </a>
    </div>
  </section>
<?php endif; ?>

<?php if ($history): ?>
  <section class="ytm-section">
    <div class="ytm-section-head">
      <h2>Ouvir de novo</h2>
      <a class="ytm-more" href="/ytmusic/history" data-ytm-nav>Ver histórico</a>
    </div>
    <?php
      $tracks = array_slice($history, 0, 8);
      $listId = 'ytm-home-history';
      $showViews = false;
      $playlistId = null;
      include __DIR__ . '/_tracks.php';
    ?>
  </section>
<?php endif; ?>

<?php if ($likes): ?>
  <section class="ytm-section">
    <div class="ytm-section-head">
      <h2><?= icon('heart', 18) ?> Curtidas</h2>
      <a class="ytm-more" href="/ytmusic/likes" data-ytm-nav>Ver todas</a>
    </div>
    <?php
      $tracks = array_slice($likes, 0, 6);
      $listId = 'ytm-home-likes';
      $showViews = false;
      $playlistId = null;
      include __DIR__ . '/_tracks.php';
    ?>
  </section>
<?php endif; ?>

<div class="ytm-crosslink">
  <div>
    <strong>Quer guardar as músicas no computador?</strong>
    <span>Baixe MP3 do YouTube direto para a biblioteca local ou ouça os arquivos que já estão nela.</span>
  </div>
  <div class="ytm-crosslink-actions">
    <a class="btn-ghost" href="/"><?= icon('disc', 16) ?> Biblioteca local</a>
    <a class="btn-ghost" href="/youtube"><?= icon('download', 16) ?> Baixar MP3</a>
  </div>
</div>
