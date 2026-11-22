const searchDialog = document.querySelector('.search-dialog');
const photoDialog = document.querySelector('.photo-dialog');
document.querySelector('.search-button').addEventListener('click', () => searchDialog.showModal());
document.querySelector('.expand-photo').addEventListener('click', () => photoDialog.showModal());
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
});
document.querySelector('#search-form').addEventListener('submit', event => {
  event.preventDefault();
  const query = document.querySelector('#search-query').value.trim();
  if (query) window.location.assign('https://auronet.auroville.biz/search/node/' + encodeURIComponent(query));
});
const mobileToggle = document.querySelector('.mobile-resources');
const mobileNav = document.querySelector('#mobile-nav');
mobileNav.innerHTML = document.querySelector('.resource-nav').innerHTML;
mobileToggle.addEventListener('click', () => {
  const expanded = mobileToggle.getAttribute('aria-expanded') === 'true';
  mobileToggle.setAttribute('aria-expanded', String(!expanded));
  mobileToggle.setAttribute('aria-label', expanded ? 'Show Auroville resources' : 'Hide Auroville resources');
  mobileNav.hidden = expanded;
});
