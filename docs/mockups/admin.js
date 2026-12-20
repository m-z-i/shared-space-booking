// Admin sample pages: filters, dialogs and the import preview work; nothing is saved.
const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const plain = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const say = (text) => {
  if (one('#toast')) one('#toast').textContent = text;
};

// Phones: keep the selected tab in view
const tab = one('.tabs [aria-current]');
one('.tabs').scrollLeft = tab.offsetLeft - 60;

for (const form of all('[data-filter]')) {
  const rows = all(`#${form.dataset.filter} tbody tr`);
  const matches = (row, { dataset, value }) =>
    dataset.f === 'text'
      ? plain(row.dataset.text).includes(plain(value.trim()))
      : !value || row.dataset[dataset.f] === value;
  const update = () => {
    for (const row of rows) row.hidden = !all('[data-f]', form).every((field) => matches(row, field));
    const shown = rows.filter((row) => !row.hidden).length;
    one('#count').textContent = shown ? `${shown} találat` : 'Nincs találat. Módosítsd a szűrőket.';
  };
  form.addEventListener('input', update);
  form.addEventListener('submit', (event) => event.preventDefault());
  update();
}

/** Calls back with the pressed button's value; Escape gives an empty value. */
function onClose(dialog, callback) {
  dialog.addEventListener('close', () => {
    callback(dialog.returnValue);
    dialog.returnValue = '';
  });
}

for (const form of all('[data-done]')) {
  onClose(form.closest('dialog'), (value) => {
    if (value === 'yes') say(form.dataset.done);
  });
}
for (const form of all('[data-save]')) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    say(form.dataset.save);
    scrollTo(0, 0);
  });
}

// Spaces and devices
if (one('.editor')) {
  const toggles = () => {
    one('[data-same]').hidden = !one('#same').checked;
    one('[data-week]').hidden = one('#same').checked;
    one('[data-season]').hidden = !one('#season').checked;
  };
  const capacity = () => {
    const single = one('#r-m').value === 'exclusive';
    one('#r-c').disabled = single;
    if (single) one('#r-c').value = 1;
  };
  const load = (r) => {
    one('#ed-h').textContent = r.n || 'Új hely vagy eszköz';
    one('#r-n').value = r.n;
    for (const input of all('[data-tr]')) input.value = r.s ? input.defaultValue : '';
    const fields = { m: r.m, c: r.c, x: r.x, l: r.l, o: r.o, z: r.z };
    for (const [id, value] of Object.entries(fields)) one(`#r-${id}`).value = value;
    one('#same').checked = true;
    one('#r-a').checked = true;
    one('#season').checked = r.s;
    toggles();
    capacity();
    say('');
  };
  const mark = (current) => {
    for (const link of all('.pick')) link.removeAttribute('aria-current');
    current?.setAttribute('aria-current', 'true');
  };

  one('#same').addEventListener('change', toggles);
  one('#season').addEventListener('change', toggles);
  one('#r-m').addEventListener('change', capacity);
  capacity();
  for (const link of all('.pick')) {
    link.addEventListener('click', () => {
      mark(link);
      load(JSON.parse(link.dataset.r));
    });
  }
  one('[data-new]').addEventListener('click', () => {
    mark();
    load({ n: '', m: 'exclusive', c: 1, x: 60, l: 0, o: '08:00', z: '20:00', s: false });
    location.hash = '#szerkesztes';
    one('#r-n').focus();
  });

  one('#r-a').addEventListener('change', (event) => {
    if (!event.target.checked) one('#off-d').showModal();
  });
  onClose(one('#off-d'), (value) => {
    if (!['cancel', 'keep'].includes(value)) one('#r-a').checked = true;
  });

  one('.editor').addEventListener('click', (event) => event.target.closest('[data-remove]')?.closest('li').remove());
  for (const form of all('[data-add]')) {
    onClose(form.closest('dialog'), (value) => {
      if (value !== 'yes') return;
      const { day, from, to, why } = Object.fromEntries(new FormData(form));
      const text = day
        ? `${day} ${from}–${to}`
        : `${from.replace('T', ' ')} – ${to.replace('T', ' ')}${why ? `, ${why}` : ''}`;
      const label = document.createElement('span');
      label.textContent = text;
      const button = document.createElement('button');
      Object.assign(button, { type: 'button', className: 'btn danger', textContent: 'Törlés' });
      button.dataset.remove = '';
      button.setAttribute('aria-label', `Törlés: ${text}`);
      const item = document.createElement('li');
      item.append(label, button);
      const list = one(`#${form.dataset.add}`);
      one('.none', list)?.remove();
      list.append(item);
    });
  }
}

// Residents
if (one('#person-d')) {
  const form = one('#person-d form');
  const handover = () => {
    const leaving = !one('#p-a').checked && form.dataset.wasActive === 'true';
    const move = leaving && form.elements.then.value === 'move';
    one('#handover').hidden = !leaving;
    one('#heir').hidden = !move;
    one('#p-h').required = move;
    form.dataset.done = !leaving
      ? 'Elmentve.'
      : move
        ? `A hozzáférést megszüntettük, a foglalásokat átadtuk: ${one('#p-h').value}.`
        : 'A hozzáférést megszüntettük, a foglalásokat lemondtuk.';
  };
  form.addEventListener('change', handover);

  for (const button of all('[data-person]')) {
    button.addEventListener('click', () => {
      const data = button.dataset.person ? JSON.parse(button.dataset.person) : [];
      const [mail = '', code = '', note = '', role = 'Lakó', , state = 'Aktív'] = data;
      const lastAdmin = role === 'Kezelő';
      one('#person-d-h').textContent = mail ? 'Lakó szerkesztése' : 'Új lakó';
      one('#p-e').value = mail;
      one('#p-c').value = code === '–' ? '' : code;
      one('#p-n').value = note;
      one('#p-r').value = role;
      one('#p-a').checked = state === 'Aktív';
      one('[data-edit]').hidden = !mail;
      one('#p-r').disabled = lastAdmin;
      one('#p-a').disabled = lastAdmin;
      form.dataset.wasActive = String(Boolean(mail) && state === 'Aktív');
      form.elements.then.value = 'cancel';
      const heirs = all('#people tbody tr')
        .filter(({ dataset }) => dataset.state === 'Aktív' && dataset.seen === 'Igen')
        .map(({ dataset }) => dataset.text.split(' '))
        .filter(([address]) => address !== mail);
      one('#p-h').replaceChildren(
        new Option('Válassz lakót', ''),
        ...heirs.map(([address, home]) => new Option(home === '–' ? address : `${home}, ${address}`, address)),
      );
      handover();
      one('#last').hidden = !lastAdmin;
      one('#p-c').required = role === 'Lakó';
      one('#person-d').showModal();
    });
  }
  one('#p-r').addEventListener('change', (event) => {
    one('#p-c').required = event.target.value === 'Lakó';
  });

  const known = all('#people tbody tr').map((row) => row.dataset.text.split(' ')[0]);
  const check = (mail, code, role, seen) => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return 'Hibás e-mail';
    if (!['tenant', 'admin'].includes(role)) return 'Hibás szerep';
    if (!/^[A-Z][0-9]{2,4}$/.test(code) && !(role === 'admin' && !code)) return 'Hibás lakáskód';
    return seen.has(mail) ? 'Már szerepel' : 'Új';
  };
  const preview = () => {
    const seen = new Set(known);
    let fresh = 0;
    const lines = one('#csv')
      .value.split('\n')
      .filter((line) => line.trim());
    const items = lines.map((line) => {
      const [address = '', code = '', , role = 'tenant'] = line.split(',').map((part) => part.trim());
      const mail = address.toLowerCase();
      const result = check(mail, code, role, seen);
      if (result === 'Új') fresh++;
      seen.add(mail);
      const state = document.createElement('b');
      state.textContent = result;
      const item = document.createElement('li');
      item.append(address, state);
      return item;
    });
    one('#prev').replaceChildren(...items);
    one('#imp-ok').textContent = `${fresh} új felvétele`;
    one('#imp-ok').disabled = fresh === 0;
  };
  one('#csv').addEventListener('input', preview);
  preview();
}

// Settings
one('#email-login')?.addEventListener('change', (event) => {
  one('#mail-warn').hidden = !event.target.checked;
});
