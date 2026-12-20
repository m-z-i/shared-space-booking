// Sample pages only: theme, dialogs, check-in and profile switches. Nothing is saved except the theme.
const $ = (selector) => document.querySelector(selector);
const store = {
  get() {
    try {
      return localStorage.getItem('mockup-theme') ?? 'system';
    } catch {
      return 'system';
    }
  },
  set(value) {
    try {
      localStorage.setItem('mockup-theme', value);
    } catch {
      /* storage blocked */
    }
  },
};
function applyTheme(theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
applyTheme(store.get());

if ($('#dark')) {
  const system = $('#system');
  const dark = $('#dark');
  const deviceDark = matchMedia('(prefers-color-scheme: dark)');
  const show = () => {
    if (system.checked) dark.checked = deviceDark.matches;
  };
  system.checked = store.get() === 'system';
  dark.checked = store.get() === 'dark';
  show();
  const change = () => {
    show();
    const theme = system.checked ? 'system' : dark.checked ? 'dark' : 'light';
    store.set(theme);
    applyTheme(theme);
  };
  system.addEventListener('change', change);
  // Choosing dark or light by hand stops following the device.
  dark.addEventListener('change', () => {
    system.checked = false;
    change();
  });
  deviceDark.addEventListener('change', show);
  $('#push').addEventListener('change', (event) => {
    $('#reminder').disabled = !event.target.checked;
  });
  $('#public').addEventListener('change', (event) => {
    $('#public-d').textContent = event.target.checked
      ? 'A lakók a nevedet, telefonszámodat és e-mail-címedet is látják.'
      : 'A lakók csak a lakáskódodat látják a foglalásaidnál.';
  });
}

for (const button of document.querySelectorAll('[data-dialog]')) {
  button.addEventListener('click', () => {
    const dialog = document.getElementById(button.dataset.dialog);
    const what = dialog.querySelector('.what');
    if (what) what.textContent = button.dataset.what;
    dialog.showModal();
  });
}

$('[data-checkin]')?.addEventListener('click', (event) => {
  $('[data-state]').textContent = '✓ Bejelentkeztél 15:10-kor';
  event.target.nextElementSibling.focus();
  event.target.remove();
});
$('[data-end]')?.addEventListener('click', () => {
  $('[data-active]').remove();
  $('#ended').textContent = 'Befejezted. A futópad 15:10-től újra foglalható.';
  const count = $('.count');
  if (count) count.textContent = '(legfeljebb 3-ból 1)';
});

// Sign-in: one view per step, chosen by the part of the address after #.
if ($('.signin')) {
  const showView = (focus) => {
    const views = [...document.querySelectorAll('.view')];
    const current = views.find((view) => '#' + view.id === location.hash) ?? views[0];
    for (const view of views) view.hidden = view !== current;
    if (focus) current.querySelector('h1').focus();
    scrollTo(0, 0);
  };
  addEventListener('hashchange', () => showView(true));
  showView(false);
  for (const form of document.querySelectorAll('[data-go]')) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      location.href = form.dataset.go;
    });
  }
  $('#mail-on').addEventListener('change', (event) => {
    $('[data-email]').hidden = !event.target.checked;
    if (location.hash !== '#belepes') location.hash = '#belepes';
  });
  $('#show').addEventListener('change', (event) => {
    $('#pw').type = event.target.checked ? 'text' : 'password';
  });
}
