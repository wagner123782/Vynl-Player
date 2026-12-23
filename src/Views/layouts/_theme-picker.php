<label class="theme-picker" title="Tema visual">
    <?= icon('palette', 16) ?>
    <select class="theme-select" aria-label="Tema visual">
        <?php foreach (vynl_theme_groups() as $groupLabel => $themes): ?>
            <optgroup label="<?= htmlspecialchars($groupLabel) ?>">
                <?php foreach ($themes as $key => $theme): ?>
                    <option value="<?= htmlspecialchars($key) ?>"><?= htmlspecialchars($theme['label']) ?></option>
                <?php endforeach; ?>
            </optgroup>
        <?php endforeach; ?>
    </select>
</label>
