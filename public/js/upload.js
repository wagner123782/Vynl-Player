(() => {
  const zone = document.getElementById('dropzone');
  if (!zone) return;

  const input = document.getElementById('audio-input');
  const fileName = document.getElementById('audio-name');
  const title = zone.querySelector('strong');
  const defaultTitle = title.textContent;
  const form = zone.closest('form');

  const show = (file) => {
    const has = !!file;
    zone.classList.toggle('has-file', has);
    zone.classList.remove('is-invalid');
    title.textContent = has ? 'Arquivo selecionado' : defaultTitle;
    fileName.textContent = has ? file.name : '';
  };

  input.addEventListener('change', () => show(input.files[0]));

  ['dragenter', 'dragover'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.add('is-over');
    })
  );
  ['dragleave', 'drop'].forEach((ev) =>
    zone.addEventListener(ev, (e) => {
      e.preventDefault();
      zone.classList.remove('is-over');
    })
  );
  zone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    show(file);
  });

  form.addEventListener('submit', (e) => {
    if (input.files.length) return;
    e.preventDefault();
    zone.classList.add('is-invalid');
    fileName.textContent = 'Escolha um arquivo de áudio para continuar.';
  });
})();
