/* Raero — tema: claro por padrão; escuro só se a pessoa escolher (guardado neste aparelho). Roda antes de pintar a tela. */
try {
  if (localStorage.getItem('raero-tema') === 'escuro') document.documentElement.dataset.tema = 'escuro';
} catch (e) {
  /* sem armazenamento: fica no claro */
}
