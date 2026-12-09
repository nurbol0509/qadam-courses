const tokenKey = 'qadam.jwt';
const $ = selector => document.querySelector(selector);
const stateLabels = {
  draft: 'Жоба', published: 'Жарияланған', archived: 'Архив',
  beginner: 'Бастапқы', intermediate: 'Орта', advanced: 'Жоғары',
  active: 'Белсенді', cancelled: 'Бас тартылған',
};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function api(url, method = 'GET', body) {
  const token = sessionStorage.getItem(tokenKey);
  const headers = {};
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const details = data.details ? '\n' + Object.entries(data.details).map(([key, value]) => key + ': ' + value).join('\n') : '';
    throw Object.assign(new Error(data.message + details), { status: response.status });
  }
  return data;
}

let toastTimer;
function notify(message) {
  const box = $('#toast');
  box.textContent = message;
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 5000);
}

function showMessage(node, message, success = false) {
  node.textContent = message;
  node.dataset.success = success;
  node.hidden = false;
}

function bindForms(user) {
  const profile = $('#profile-card');
  if (profile && user) {
    profile.hidden = false;
    $('#auth-forms').hidden = true;
    $('#profile-name').textContent = user.name;
    $('#profile-email').textContent = user.email;
    $('#profile-role').textContent = user.role === 'admin' ? 'Әкімші' : 'Тыңдаушы';
    $('#logout').onclick = () => {
      sessionStorage.removeItem(tokenKey);
      location.assign('/account');
    };
  }
  for (const form of [$('#login-form'), $('#register-form')].filter(Boolean)) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      const message = form.querySelector('.form-message');
      const data = Object.fromEntries(new FormData(form));
      const register = form.id === 'register-form';
      button.disabled = true;
      message.hidden = true;
      try {
        const result = await api(register ? '/auth/register' : '/auth/login', 'POST', data);
        if (register) {
          showMessage(message, 'Тіркелгі құрылды. Енді жүйеге кіріңіз.', true);
          $('#login-email').value = data.email;
          $('#login-password').focus();
          form.reset();
        } else {
          sessionStorage.setItem(tokenKey, result.token);
          location.assign('/account');
        }
      } catch (error) {
        showMessage(message, error.message);
      } finally {
        button.disabled = false;
      }
    });
  }
}

function setupCourse(user) {
  const form = $('#enroll-form');
  if (!form) return;
  $('#enroll-login').hidden = Boolean(user);
  form.hidden = user?.role !== 'customer';
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      await api('/api/enrollments', 'POST', { course_id: Number(form.dataset.courseId) });
      location.assign('/learning');
    } catch (error) {
      notify(error.message);
      button.disabled = false;
    }
  };
  const currencyForm = $('#currency-form');
  currencyForm.onsubmit = async event => {
    event.preventDefault();
    const result = $('#currency-result');
    const button = currencyForm.querySelector('button');
    button.disabled = true;
    try {
      const currency = new FormData(currencyForm).get('currency');
      const quote = await api(`/api/courses/${form.dataset.courseId}/price/${currency}`);
      const price = new Intl.NumberFormat('kk-KZ', { style: 'currency', currency }).format(quote.convertedPrice);
      showMessage(result, `${price} · ${quote.provider} · ${quote.date}`, true);
    } catch (error) {
      showMessage(result, error.message);
    } finally {
      button.disabled = false;
    }
  };
}

async function loadLearning(user) {
  const root = $('#learning');
  if (!root) return;
  if (!user) {
    const link = element('a', 'Жазылуларыңызды көру үшін кіріңіз');
    link.href = '/account';
    root.replaceChildren(link);
    return;
  }
  const enrollments = await api('/api/enrollments');
  if (!enrollments.length) root.textContent = 'Әзірге курсқа жазылған жоқсыз.';
  for (const enrollment of enrollments) {
    const base = `/api/enrollments/${enrollment.id}`;
    const [summary, course, lessons, marks] = await Promise.all([
      api(base + '/summary'), api('/api/courses/' + enrollment.course_id),
      api('/api/lessons?course_id=' + enrollment.course_id), api('/api/progress?enrollment_id=' + enrollment.id),
    ]);
    const panel = element('article', undefined, 'panel');
    const status = element('p', stateLabels[enrollment.status] + ' · #' + enrollment.id, 'tag');
    const meter = element('progress');
    meter.max = 100;
    meter.value = summary.percent;
    meter.setAttribute('aria-label', 'Оқу прогресі');
    panel.append(status, element('h2', course.title), meter, element('p', `${summary.completed_lessons} / ${summary.total_lessons} сабақ аяқталды · ${summary.percent}%`));
    for (const lesson of lessons.sort((a, b) => a.position - b.position)) {
      const saved = marks.find(mark => mark.lesson_id === lesson.id);
      const label = element('label', undefined, 'check-row');
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.checked = Boolean(saved?.completed);
      checkbox.disabled = enrollment.status !== 'active';
      checkbox.onchange = async () => {
        checkbox.disabled = true;
        try {
          await api('/api/progress' + (saved ? '/' + saved.id : ''), saved ? 'PUT' : 'POST', {
            enrollment_id: enrollment.id, lesson_id: lesson.id, completed: checkbox.checked,
          });
          location.reload();
        } catch (error) {
          checkbox.checked = !checkbox.checked;
          checkbox.disabled = false;
          notify(error.message);
        }
      };
      label.append(checkbox, element('span', lesson.title));
      panel.append(label);
    }
    if (enrollment.status === 'active') {
      const cancel = element('button', 'Жазылудан бас тарту', 'secondary');
      cancel.onclick = async () => {
        if (!confirm('Курсқа жазылудан бас тартасыз ба?')) return;
        try {
          await api(base, 'PUT', { student_id: enrollment.student_id, course_id: enrollment.course_id, status: 'cancelled' });
          location.reload();
        } catch (error) { notify(error.message); }
      };
      panel.append(cancel);
    }
    root.append(panel);
  }
}

async function setupManager(user) {
  const manager = $('#manager');
  if (!manager || user?.role !== 'admin') return;
  manager.hidden = false;
  $('#manage-access').hidden = true;
  const schemas = JSON.parse(manager.dataset.schemas);
  const select = $('#resource');
  const fields = $('#fields');
  const records = $('#records');
  const form = $('#resource-form');
  const errorBox = $('#form-error');
  const save = $('#save-resource');
  let editing = null;
  let generation = 0;
  const labels = {
    title: 'Атауы', slug: 'Бірегей URL атауы (slug)', description: 'Сипаттама', teacher_id: 'Оқытушы',
    category: 'Санат', level: 'Деңгей', price: 'Бағасы (₸)', duration_hours: 'Ұзақтығы (сағат)', status: 'Күйі',
    name: 'Аты-жөні', email: 'Email', specialty: 'Мамандығы', course_id: 'Курс', content: 'Сабақ мазмұны',
    position: 'Рет нөмірі', duration_minutes: 'Ұзақтығы (мин)', student_id: 'Студент',
    enrollment_id: 'Курсқа жазылу', lesson_id: 'Сабақ', completed: 'Аяқталды ма?',
  };

  async function build(row) {
    const resource = select.value;
    const version = ++generation;
    editing = row?.id ?? null;
    fields.replaceChildren();
    errorBox.hidden = true;
    save.disabled = true;
    const action = editing ? 'Өзгерісті сақтау' : resource === 'courses' ? 'Курс қосу' : 'Жаңа жазба қосу';
    save.textContent = action;
    $('#form-title').textContent = editing ? 'Өңдеу · #' + editing : action;
    for (const [key, [type, first, second, ...rest]] of Object.entries(schemas[resource])) {
      const input = element(['enum', 'id', 'bool'].includes(type) ? 'select' : ['description', 'content'].includes(key) ? 'textarea' : 'input');
      if (input.tagName === 'SELECT') {
        let choices;
        if (type === 'id') {
          const rows = await api('/api/' + first);
          if (version !== generation) return;
          choices = [['', 'Таңдаңыз'], ...rows.map(record => [record.id, record.name || record.title || '#' + record.id])];
        } else {
          choices = type === 'bool' ? [['false', 'Жоқ'], ['true', 'Иә']] : [first, second, ...rest].map(value => [value, stateLabels[value]]);
        }
        for (const [value, text] of choices) input.add(new Option(text, value));
      } else if (type === 'int') {
        Object.assign(input, { type: 'number', min: first, max: second, step: 1 });
      } else if (type === 'email') {
        Object.assign(input, { type: 'email', maxLength: 254 });
      } else if (type === 'text') {
        Object.assign(input, { minLength: first, maxLength: second });
      } else if (type === 'slug') {
        Object.assign(input, { pattern: '[a-z0-9]+(?:-[a-z0-9]+)*', maxLength: 100 });
      }
      const label = element('label', labels[key] || key);
      input.id = label.htmlFor = 'field-' + key;
      input.name = key;
      input.required = true;
      if (row) input.value = String(row[key]);
      fields.append(label, input);
    }
    save.disabled = false;
  }

  async function load() {
    const resource = select.value;
    const rows = await api('/api/' + resource);
    if (resource !== select.value) return;
    records.replaceChildren();
    if (!rows.length) records.textContent = 'Әзірге жазба жоқ.';
    for (const row of rows) {
      const item = element('div', undefined, 'record');
      item.dataset.id = row.id;
      const info = element('div');
      info.append(element('strong', row.name || row.title || 'Жазба'), element('small', '#' + row.id + ' · ' + (row.email || row.slug || stateLabels[row.status] || '')));
      const actions = element('div', undefined, 'actions');
      const edit = element('button', 'Өңдеу', 'secondary');
      edit.onclick = () => build(row).catch(error => notify(error.message));
      const remove = element('button', 'Жою', 'danger');
      remove.onclick = async () => {
        if (!confirm(`#${row.id} жазбасын жою керек пе?`)) return;
        try {
          await api(`/api/${resource}/${row.id}`, 'DELETE');
          if (editing === row.id) await build();
          await load();
          notify(`#${row.id} жазбасы жойылды`);
        } catch (error) { notify(error.message); }
      };
      actions.append(edit, remove);
      item.append(info, actions);
      records.append(item);
    }
  }

  form.onsubmit = async event => {
    event.preventDefault();
    const resource = select.value;
    const data = {};
    for (const [key, [type]] of Object.entries(schemas[resource])) {
      const value = form.elements.namedItem(key).value;
      data[key] = ['int', 'id'].includes(type) ? Number(value) : type === 'bool' ? value === 'true' : value;
    }
    save.disabled = true;
    errorBox.hidden = true;
    try {
      const row = await api('/api/' + resource + (editing ? '/' + editing : ''), editing ? 'PUT' : 'POST', data);
      await load();
      await build();
      notify(`#${row.id} жазбасы сақталды`);
    } catch (error) {
      showMessage(errorBox, error.message);
      save.disabled = false;
    }
  };
  const reset = () => Promise.all([build(), load()]).catch(error => notify(error.message));
  select.onchange = reset;
  $('#refresh').onclick = () => load().catch(error => notify(error.message));
  $('#clear').onclick = () => build().catch(error => notify(error.message));
  await reset();
}

async function start() {
  let user;
  if (sessionStorage.getItem(tokenKey)) {
    try {
      user = (await api('/api/profile')).user;
    } catch (error) {
      if (error.status === 401) sessionStorage.removeItem(tokenKey);
      notify(error.message);
    }
  }
  if (user) {
    $('#account-link').textContent = 'Профиль';
    for (const node of document.querySelectorAll('[data-member]')) node.hidden = false;
    if (user.role === 'admin') for (const node of document.querySelectorAll('[data-admin]')) node.hidden = false;
  }
  bindForms(user);
  setupCourse(user);
  await Promise.all([loadLearning(user), setupManager(user)]);
}

start().catch(error => notify(error.message));
