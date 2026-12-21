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
    dialog.trigger = button;
    dialog.showModal();
  });
}

// Extend (FR-BOOK-010): move the end of the booking whose button opened the dialog.
for (const button of document.querySelectorAll('[data-extend]')) {
  button.addEventListener('click', () => {
    const dialog = button.closest('dialog');
    const end = dialog.querySelector('input:checked').value;
    const owner = dialog.trigger.closest('.card, .next');
    const until = owner.querySelector('[data-until]');
    until.textContent = until.dataset.until.replace('{t}', end);
    for (const other of owner.querySelectorAll('[data-what]'))
      other.dataset.what = other.dataset.what.replace(/\d\d?:\d\d(?=-ig|$|,)/, end);
    if (owner.dataset.period) {
      const period = JSON.parse(owner.dataset.period);
      owner.dataset.period = JSON.stringify({ ...period, to: minutesOf(end) });
    }
    dialog.trigger.remove();
    owner.querySelector('.btn').focus();
    $('#ended').textContent = `Meghosszabbítva ${end}-ig.`;
  });
}

// Gym sample data: places left by other residents today, [from, to, free] in minutes (slot list).
const free = [
  [900, 950, 3],
  [950, 990, 1],
  [990, 1110, 5],
  [1110, 1170, 0],
  [1170, 1320, 5],
];
const time = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const minutesOf = (hhmm) => hhmm.split(':').reduce((h, m) => h * 60 + Number(m));
const fits = (from, to, places) => free.every(([s, e, n]) => e <= from || s >= to || n >= places);
/** Why a gym period cannot be booked (BR-002, BR-014), or '' if it can. Tomorrow is all free. */
function gymProblem(from, to, places, day = 'Ma') {
  if (to <= from) return 'A befejezés legyen a kezdés után.';
  if (to - from < 10) return 'Legalább 10 perc foglalható.';
  if (to - from > 90) return 'Az edzőterem legfeljebb 90 percre foglalható.';
  if (day !== 'Ma') return '';
  const busy = free.find(([s, e, n]) => s < to && e > from && n < places);
  return busy ? `${time(Math.max(busy[0], from))}-tól nincs elég hely ${places} főnek.` : '';
}
/** Select a time, adding it first if the list does not offer it (e.g. after an extension). */
function choose(select, minutes) {
  if (![...select.options].some((o) => Number(o.value) === minutes)) {
    const option = new Option(time(minutes), minutes);
    const after = [...select.options].find((o) => Number(o.value) > minutes);
    select.add(option, after ?? null);
  }
  select.value = String(minutes);
}

// Quick start (FR-BOOK-009, BR-021): the whole period from now must have places for the party.
const book = $('[data-book]');
if (book) {
  const now = 15 * 60 + 10;
  const sum = $('[data-sum]');
  const submit = $('[data-submit]');
  const fit = $('[data-fit]');
  const update = () => {
    const quick = book.elements.mode.value === 'now';
    for (const part of book.querySelectorAll('[data-mode]'))
      part.hidden = part.dataset.mode !== (quick ? 'now' : 'later');
    const places = 1 + Number($('[data-guests]').value);
    fit.hidden = true;
    submit.disabled = false;
    submit.textContent = quick ? 'Indítás most' : 'Lefoglalom';
    if (!quick) {
      const from = Number($('[data-start]').value);
      const to = Number($('[data-stop]').value);
      const problem = gymProblem(from, to, places);
      submit.disabled = Boolean(problem);
      if (problem) sum.textContent = `${problem} Válassz másik időpontot.`;
      else sum.innerHTML = `<b>Ma ${time(from)}–${time(to)}</b>, ${places} hely`;
      return;
    }
    const minutes = Number($('[data-duration]').value);
    if (fits(now, now + minutes, places)) {
      sum.innerHTML = `<b>Ma ${time(now)}–${time(now + minutes)}</b>, ${places} hely`;
      return;
    }
    // Never shorten silently: offer the longest free duration (≥ the 10 min minimum, BR-002).
    let longest = 0;
    while (longest < 90 && fits(now, now + longest + 5, places)) longest += 5;
    const busy = free.find(([s, e, n]) => s < now + minutes && e > now && n < places);
    sum.textContent = `${time(Math.max(busy[0], now))}-tól nincs elég hely ${places} főnek, így most nem indítható ${minutes} percre.`;
    submit.disabled = true;
    if (longest >= 10) {
      fit.hidden = false;
      fit.textContent = `Indítás ${longest} percre (${time(now + longest)}-ig)`;
    }
  };
  book.addEventListener('change', update);
  fit.addEventListener('click', () => {
    const select = $('[data-duration]');
    const minutes = fit.textContent.match(/\d+/)[0];
    if (![...select.options].some((o) => o.value === minutes)) select.add(new Option(`${minutes} perc`, minutes));
    select.value = minutes;
    update();
    submit.focus();
  });
  book.addEventListener('change', () => ($('[data-prefill]').hidden = true));
  // Book again (FR-BOOK-007): only fills the form; nothing is booked until the tenant confirms.
  for (const link of document.querySelectorAll('[data-rebook]')) {
    link.addEventListener('click', () => {
      const [from, to, guests] = link.dataset.rebook.split('-');
      book.elements.mode.value = 'later';
      $('[data-start]').value = from;
      $('[data-stop]').value = to;
      $('[data-guests]').value = guests;
      update();
      $('[data-prefill]').hidden = false;
    });
  }
  update();
}

// Modify (FR-BOOK-005): same reservation, new period; kept unchanged if the new period is not free.
const modify = $('[data-modify]');
const card = $('[data-dialog="mod-d"]')?.closest('.card');
/** Extension options of the upcoming gym booking, recomputed from its period (BR-023). */
function renderExtend({ day, from, to }) {
  const options = [15, 30, 45].map((m) => ({ m, end: to + m, why: gymProblem(from, to + m, 2, day) }));
  const firstFree = options.find((o) => !o.why);
  const reasons = [...new Set(options.filter((o) => o.why).map((o) => o.why))].join(' ');
  $('#ext2-d .opts').innerHTML =
    '<legend class="sr">Mennyivel?</legend>' +
    options
      .map(
        (o) =>
          `<label><input type="radio" name="ext2" value="${time(o.end)}"${o === firstFree ? ' checked' : ''}${
            o.why ? ' disabled aria-describedby="ext2-why"' : ''
          } />+${o.m} perc, ${time(o.end)}-ig</label>`,
      )
      .join('') +
    (reasons ? `<small id="ext2-why">${reasons}</small>` : '');
  $('#ext2-d [data-extend]').disabled = !firstFree;
}
if (modify && card) {
  const places = 2;
  const field = (name) => modify.querySelector(`[data-${name}]`);
  const read = () => ({ day: field('day').value, from: Number(field('start').value), to: Number(field('stop').value) });
  const label = ({ day, from, to }) => `${day} ${time(from)}–${time(to)}`;
  const check = () => {
    const next = read();
    const current = JSON.parse(card.dataset.period);
    const same = label(next) === label(current);
    const problem = gymProblem(next.from, next.to, places, next.day);
    field('save').disabled = same || Boolean(problem);
    field('mod-sum').textContent = same
      ? 'Nincs változás.'
      : problem
        ? `${problem} A foglalásod változatlan marad.`
        : `Új időpont: ${label(next)}, ${places} hely.`;
  };
  card.dataset.period = JSON.stringify({ day: 'Ma', from: 1020, to: 1080 });
  renderExtend(JSON.parse(card.dataset.period));
  $('[data-dialog="mod-d"]').addEventListener('click', () => {
    const current = JSON.parse(card.dataset.period);
    field('day').value = current.day;
    choose(field('start'), current.from);
    choose(field('stop'), current.to);
    check();
  });
  modify.addEventListener('change', check);
  field('save').addEventListener('click', () => {
    const next = read();
    card.dataset.period = JSON.stringify(next);
    const when = card.querySelector('[data-until]');
    when.textContent = label(next);
    when.dataset.until = `${next.day} ${time(next.from)}–{t}`;
    for (const button of card.querySelectorAll('[data-what]'))
      button.dataset.what = button.dataset.what.replace(/(Ma|Holnap) \d\d?:\d\d–\d\d?:\d\d/, label(next));
    renderExtend(next);
    $('#ended').textContent = `Módosítva: ${label(next)}.`;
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

// Install popup (FR-PWA-005): phones only, never when installed or during a booking.
// The real app shows "Install" only after the browser's `beforeinstallprompt` event and counts
// visits and dismissals (BR-025); this sample shows it once per browser session.
const install = $('#install-d');
if (install) {
  const forced = new URLSearchParams(location.search).get('install');
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const phone = matchMedia('(pointer: coarse) and (max-width: 767px)').matches;
  const ios = forced ? forced === 'ios' : /iPhone|iPod/.test(navigator.userAgent);
  let seen = false;
  try {
    seen = sessionStorage.getItem('mockup-install-seen') === '1';
  } catch {
    /* storage blocked */
  }
  if (forced || (phone && !installed && !seen && location.hash !== '#foglalas')) {
    for (const part of install.querySelectorAll('[data-os]')) part.hidden = (part.dataset.os === 'ios') !== ios;
    install.addEventListener('close', () => {
      try {
        sessionStorage.setItem('mockup-install-seen', '1');
      } catch {
        /* storage blocked */
      }
      if (install.returnValue === 'install') $('#ended').textContent = 'Telepítve: az alkalmazás a főképernyőn van.';
    });
    install.showModal();
  }
}
