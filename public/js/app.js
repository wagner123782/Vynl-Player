(() => {
  // Mensagens flash somem sozinhas (e ao clicar).
  document.querySelectorAll('.flash').forEach((el) => {
    const hide = () => {
      el.classList.add('is-hiding');
      setTimeout(() => el.remove(), 250);
    };
    const timer = setTimeout(hide, 5000);
    el.addEventListener('click', () => {
      clearTimeout(timer);
      hide();
    });
  });

  // Confirmação antes de enviar formulários destrutivos.
  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      if (!window.confirm(form.dataset.confirm)) e.preventDefault();
    });
  });
})();
