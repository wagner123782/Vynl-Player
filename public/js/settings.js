(() => {
    'use strict';

    const veil = document.getElementById('background_veil');
    const output = document.getElementById('veil-value');
    const fileInput = document.getElementById('background');
    const preview = document.getElementById('bg-preview');
    const badge = document.getElementById('bg-preview-badge');
    const floatCount = document.getElementById('float_count');
    const floatCountValue = document.getElementById('float-count-value');

    const paintVeil = () => {
        if (!veil) {
            return;
        }
        const value = Number(veil.value) || 0;
        if (output) {
            output.textContent = String(value);
        }
        veil.style.setProperty('--fill', Math.round((value / 90) * 100) + '%');
        document.documentElement.style.setProperty('--custom-bg-veil', value + '%');
    };

    if (veil) {
        paintVeil();
        veil.addEventListener('input', paintVeil);
    }

    const paintFloatCount = () => {
        if (!floatCount) {
            return;
        }
        const value = Number(floatCount.value) || 3;
        if (floatCountValue) {
            floatCountValue.textContent = String(value);
        }
        floatCount.style.setProperty('--fill', Math.round(((value - 3) / 21) * 100) + '%');
    };

    if (floatCount) {
        paintFloatCount();
        floatCount.addEventListener('input', paintFloatCount);
    }

    if (fileInput && preview) {
        fileInput.addEventListener('change', () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) {
                return;
            }
            preview.style.backgroundImage = 'url("' + URL.createObjectURL(file) + '")';
            preview.classList.remove('is-empty');
            if (badge) {
                badge.textContent = 'Prévia';
            }
        });
    }
})();
