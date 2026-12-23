<?php
$settings = $settings ?? [];
$appearance = vynl_appearance($settings);
$currentTheme = $appearance['theme'];
$bgUrl = $appearance['background_url'];
$veil = $appearance['veil'];
$maxImageMb = $maxImageMb ?? 2;
$floats = vynl_float_settings($settings);
$floatChars = vynl_float_characters();
$maxGifs = vynl_float_max_gifs();
$floatCountFill = (int) round(($floats['count'] - 3) / 21 * 100);
?>
<div class="page-head">
    <div>
        <h1>Configurações</h1>
        <p class="sub">Deixe o Vynl com a sua cara: escolha um tema, use uma foto de fundo e solte personagens e GIFs pela tela.</p>
    </div>
</div>

<div class="settings-stack">
    <section class="settings-section">
        <div class="settings-head">
            <h2><?= icon('palette', 18) ?> Tema</h2>
            <p class="sub">Vale para a biblioteca e para o YouTube Music. A troca é imediata e fica salva automaticamente.</p>
        </div>

        <div class="theme-groups">
            <?php foreach (vynl_theme_groups() as $groupLabel => $themes): ?>
                <div class="theme-group">
                    <h3><?= htmlspecialchars($groupLabel) ?></h3>
                    <div class="theme-cards" role="radiogroup" aria-label="<?= htmlspecialchars($groupLabel) ?>">
                        <?php foreach ($themes as $key => $theme): ?>
                            <?php [$swBg, $swAccent, $swAccent2] = vynl_theme_swatch($key); ?>
                            <label class="theme-card">
                                <input class="theme-select" type="radio" name="theme" value="<?= htmlspecialchars($key) ?>"
                                    <?= $key === $currentTheme ? 'checked' : '' ?>>
                                <span class="theme-card-body">
                                    <span class="theme-swatches" aria-hidden="true"
                                          style="background:<?= htmlspecialchars($swBg) ?>">
                                        <span class="theme-swatch-bar" style="background:<?= htmlspecialchars($swAccent) ?>"></span>
                                        <span class="theme-swatch-dot" style="background:<?= htmlspecialchars($swAccent2) ?>"></span>
                                    </span>
                                    <span class="theme-card-label"><?= htmlspecialchars($theme['label']) ?></span>
                                    <span class="theme-card-check" aria-hidden="true"><?= icon('check', 12) ?></span>
                                </span>
                            </label>
                        <?php endforeach; ?>
                    </div>
                </div>
            <?php endforeach; ?>
        </div>
    </section>

    <section class="settings-section">
        <div class="settings-head">
            <h2><?= icon('image', 18) ?> Fundo personalizado</h2>
            <p class="sub">Envie uma foto (JPG, PNG ou WebP, até <?= (int) $maxImageMb ?> MB). Ela aparece atrás dos painéis nos dois módulos.</p>
        </div>

        <div class="bg-preview<?= $bgUrl === '' ? ' is-empty' : '' ?>" id="bg-preview"
            <?= $bgUrl !== '' ? 'style="background-image:url(\'' . htmlspecialchars($bgUrl) . '\')"' : '' ?>>
            <span class="bg-preview-empty"><?= icon('image', 26) ?><span>Nenhuma foto de fundo ainda</span></span>
            <span class="bg-preview-badge" id="bg-preview-badge"><?= $bgUrl === '' ? 'Prévia' : 'Fundo atual' ?></span>
        </div>

        <form class="settings-form" method="post" action="/settings/background" enctype="multipart/form-data">
            <div class="field">
                <label for="background"><?= $bgUrl === '' ? 'Foto de fundo' : 'Trocar foto de fundo' ?>
                    <span class="opt">opcional</span></label>
                <input id="background" type="file" name="background" accept="image/jpeg,image/png,image/webp">
                <small class="help">Escolha uma imagem com boa resolução; ela será ajustada para cobrir a tela.</small>
            </div>

            <div class="field">
                <label for="background_veil">Véu do tema sobre a foto <span class="opt"><span id="veil-value"><?= $veil ?></span>%</span></label>
                <input class="slider" id="background_veil" type="range" name="background_veil"
                    min="0" max="90" step="5" value="<?= $veil ?>"
                    style="--fill:<?= (int) round($veil / 90 * 100) ?>%">
                <small class="help">Mais véu deixa a foto mais discreta e o texto mais legível; menos véu mostra a imagem com força total.</small>
            </div>

            <div class="form-actions">
                <button class="btn" type="submit"><?= icon('check', 16) ?> Salvar fundo</button>
            </div>
        </form>

        <?php if ($bgUrl !== ''): ?>
            <form class="bg-remove-form" method="post" action="/settings/background/remove"
                  data-confirm="Remover a foto de fundo personalizada?">
                <button class="btn-danger" type="submit"><?= icon('trash', 16) ?> Remover foto de fundo</button>
            </form>
        <?php endif; ?>
    </section>

    <section class="settings-section" id="flutuantes">
        <div class="settings-head">
            <h2><?= icon('sparkles', 18) ?> Personagens e GIFs flutuando</h2>
            <p class="sub">Escolha personagens e envie GIFs para flutuarem soltos pela tela, passando por cima dos painéis sem bloquear cliques.</p>
        </div>

        <form class="settings-form" method="post" action="/settings/floats">
            <label class="float-toggle">
                <input type="checkbox" name="float_enabled" value="1" <?= $floats['enabled'] ? 'checked' : '' ?>>
                <span class="float-toggle-track" aria-hidden="true"></span>
                <span class="float-toggle-text">
                    <strong>Ativar flutuantes</strong>
                    <small>Mostra os personagens e GIFs escolhidos nas telas da biblioteca e do YouTube Music.</small>
                </span>
            </label>

            <div class="field">
                <label>Personagens <span class="opt">escolha quantos quiser</span></label>
                <div class="float-chars">
                    <?php foreach ($floatChars as $char): ?>
                        <label class="float-char">
                            <input type="checkbox" name="float_chars[]" value="<?= htmlspecialchars($char) ?>"
                                <?= in_array($char, $floats['chars'], true) ? 'checked' : '' ?>>
                            <span aria-hidden="true"><?= htmlspecialchars($char) ?></span>
                        </label>
                    <?php endforeach; ?>
                </div>
                <small class="help">Os personagens são emojis animados pelo movimento; desmarque todos se quiser usar só os GIFs.</small>
            </div>

            <div class="field-row">
                <div class="field">
                    <label for="float_count">Quantidade <span class="opt"><span id="float-count-value"><?= $floats['count'] ?></span></span></label>
                    <input class="slider" id="float_count" type="range" name="float_count"
                        min="3" max="24" step="1" value="<?= $floats['count'] ?>"
                        style="--fill:<?= $floatCountFill ?>%">
                    <small class="help">Total de itens soltos pela tela.</small>
                </div>
                <div class="field">
                    <label for="float_speed">Velocidade</label>
                    <select class="input" id="float_speed" name="float_speed">
                        <option value="slow" <?= $floats['speed'] === 'slow' ? 'selected' : '' ?>>Lento</option>
                        <option value="normal" <?= $floats['speed'] === 'normal' ? 'selected' : '' ?>>Normal</option>
                        <option value="fast" <?= $floats['speed'] === 'fast' ? 'selected' : '' ?>>Rápido</option>
                    </select>
                    <small class="help">Quão rápido eles passeiam pela tela.</small>
                </div>
            </div>

            <div class="form-actions">
                <button class="btn" type="submit"><?= icon('check', 16) ?> Salvar flutuantes</button>
            </div>
        </form>

        <div class="float-gifs">
            <div class="float-gifs-head">
                <h3>GIFs personalizados</h3>
                <span class="help"><?= count($floats['gifs']) ?>/<?= $maxGifs ?> · GIF, PNG, WebP ou JPG · até <?= (int) $maxImageMb ?> MB cada</span>
            </div>

            <?php if ($floats['gifs'] !== []): ?>
                <div class="float-gif-grid">
                    <?php foreach ($floats['gifs'] as $gif): ?>
                        <div class="float-gif-card">
                            <img src="/<?= htmlspecialchars($gif) ?>" alt="GIF flutuante" loading="lazy">
                            <form method="post" action="/settings/floats/gifs/remove"
                                  data-confirm="Remover este GIF dos flutuantes?">
                                <input type="hidden" name="gif" value="<?= htmlspecialchars($gif) ?>">
                                <button class="icon-btn float-gif-remove" type="submit" title="Remover GIF" aria-label="Remover GIF">
                                    <?= icon('trash', 14) ?>
                                </button>
                            </form>
                        </div>
                    <?php endforeach; ?>
                </div>
            <?php else: ?>
                <p class="sub float-gifs-empty">Nenhum GIF enviado ainda.</p>
            <?php endif; ?>

            <?php if (count($floats['gifs']) < $maxGifs): ?>
                <form class="settings-form float-gif-form" method="post" action="/settings/floats/gifs" enctype="multipart/form-data">
                    <div class="field">
                        <label for="float_gifs">Enviar GIFs <span class="opt">até <?= $maxGifs - count($floats['gifs']) ?> restantes</span></label>
                        <input id="float_gifs" type="file" name="float_gifs[]"
                               accept="image/gif,image/png,image/webp,image/jpeg" multiple>
                        <small class="help">Você pode selecionar vários arquivos de uma vez. Cada um flutua do tamanho ideal para ficar visível.</small>
                    </div>
                    <div class="form-actions">
                        <button class="btn-ghost" type="submit"><?= icon('upload', 16) ?> Enviar GIFs</button>
                    </div>
                </form>
            <?php else: ?>
                <p class="help">Limite de <?= $maxGifs ?> GIFs atingido. Remova algum para enviar outro.</p>
            <?php endif; ?>
        </div>
    </section>
</div>

<script src="/js/settings.js"></script>
