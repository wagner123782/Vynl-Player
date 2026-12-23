(() => {
    'use strict';

    const layer = document.getElementById('vynl-floats');
    const dataEl = document.getElementById('vynl-floats-data');
    if (!layer || !dataEl) {
        return;
    }

    let data;
    try {
        data = JSON.parse(dataEl.textContent || '{}');
    } catch {
        return;
    }

    const items = Array.isArray(data.items)
        ? data.items.filter((item) => item && typeof item.value === 'string' && item.value !== '')
        : [];
    if (!items.length) {
        return;
    }

    const count = Math.max(1, Math.min(40, Number(data.count) || 10));
    const baseDuration = Math.max(4, Number(data.duration) || 14);
    const random = (min, max) => min + Math.random() * (max - min);
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

    const shuffled = (list) => {
        const copy = list.slice();
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    };

    const frag = document.createDocumentFragment();
    let queue = [];

    for (let i = 0; i < count; i++) {
        if (queue.length === 0) {
            queue = shuffled(items);
        }
        const item = queue.shift();
        const isImage = item.type === 'image';

        const el = document.createElement(isImage ? 'img' : 'span');
        el.className = 'vynl-float ' + (isImage ? 'is-image' : 'is-emoji');
        if (isImage) {
            el.src = item.value;
            el.alt = '';
            el.loading = 'lazy';
        } else {
            el.textContent = item.value;
        }

        const x0 = random(2, 88);
        const y0 = random(3, 84);
        const x1 = clamp(x0 + random(-20, 20), 1, 92);
        const y1 = clamp(y0 + random(-18, 18), 1, 88);
        const x2 = clamp(x1 + random(-16, 16), 1, 92);
        const y2 = clamp(y1 + random(-16, 16), 1, 88);

        el.style.setProperty('--x0', x0.toFixed(1) + 'vw');
        el.style.setProperty('--y0', y0.toFixed(1) + 'vh');
        el.style.setProperty('--x1', x1.toFixed(1) + 'vw');
        el.style.setProperty('--y1', y1.toFixed(1) + 'vh');
        el.style.setProperty('--x2', x2.toFixed(1) + 'vw');
        el.style.setProperty('--y2', y2.toFixed(1) + 'vh');
        el.style.setProperty('--r0', random(-16, 16).toFixed(1) + 'deg');
        el.style.setProperty('--r1', random(-16, 16).toFixed(1) + 'deg');
        el.style.setProperty('--r2', random(-16, 16).toFixed(1) + 'deg');
        el.style.setProperty('--s0', random(0.86, 1.1).toFixed(2));
        el.style.setProperty('--s1', random(0.86, 1.12).toFixed(2));
        el.style.setProperty('--s2', random(0.86, 1.1).toFixed(2));
        el.style.setProperty('--float-dur', (baseDuration * random(0.75, 1.25)).toFixed(2) + 's');
        el.style.setProperty('--float-delay', (-random(0, baseDuration)).toFixed(2) + 's');
        el.style.setProperty(
            '--float-size',
            (isImage ? random(44, 78) : random(24, 40)).toFixed(0) + 'px'
        );

        frag.appendChild(el);
    }

    layer.appendChild(frag);
})();
