const $ = s => document.querySelector(s);
let csrf = '', pages = [], current = null, dirty = false, setup = false, busy = false;
const fields = new Map();
const requestedSection = ['#pages', '#media', '#activity'].includes(location.hash) ? location.hash : '';
const requestedNext = new URLSearchParams(location.search).get('next');
const loginDestination = requestedNext && /^\/admin\/(?:content|air|manage)\/(?:[?#].*)?$/.test(requestedNext) ? requestedNext : '/admin/content/';
$('#toggle-password').onclick = () => {
  const password = $('#login-form').elements.password, show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  $('#toggle-password').textContent = show ? 'Hide password' : 'Show password';
  $('#toggle-password').setAttribute('aria-pressed', String(show));
};
function say(message, error = false) { $('#status').textContent = message; $('#status').dataset.error = error; }
async function api(path, body) {
  const response = await fetch('/api/admin/' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') { $('#dashboard').hidden = true; $('#login').hidden = false; $('#logout').hidden = true; }
    throw Error(result.error || 'The request failed.');
  }
  return result;
}
function element(tag, text, className) { const el = document.createElement(tag); if (text) el.textContent = text; if (className) el.className = className; return el; }
function canLeave() { return !dirty || confirm('Discard unsaved changes?'); }
async function loadPages() { pages = await api('pages'); drawPages(); }
function drawPages() {
  const term = $('#page-search').value.toLowerCase();
  const shown = pages.filter(p => (p.title + ' ' + p.id).toLowerCase().includes(term));
  $('#page-count').textContent = pages.length + ' pages and shared layouts';
  $('#page-list').replaceChildren(...shown.map(page => {
    const row = element('button', '', 'page-row'), copy = element('span');
    row.type = 'button'; copy.append(element('strong', page.title), element('small', page.id + ' · ' + page.fields + ' editable fields'));
    row.append(copy, element('span', page.state, 'badge'));
    row.onclick = async () => { if (!canLeave() || busy) return; try { openPage(await api('pages/' + page.id)); } catch (e) { say(e.message, true); } };
    return row;
  }));
}
function publicUrl(value) { return value.replace('{{root}}', '/'); }
function openPage(page) {
  current = page; dirty = false; fields.clear();
  $('#pages-panel').hidden = true; $('#edit-panel').hidden = false;
  $('#page-title').textContent = page.title; $('#page-state').textContent = page.state;
  $('#stale-notice').hidden = !page.stale; $('#field-search').value = '';
  $('#page-fields').replaceChildren(...page.fields.map((field, i) => {
    const card = element('div', '', 'field-card'), label = element('label');
    const text = field.kind === 'text';
    const input = document.createElement(text ? 'textarea' : 'input');
    input.id = 'field-' + i; input.value = field.value; input.maxLength = text ? 20000 : 2000;
    if (text) input.rows = field.value.length > 200 ? 5 : 2;
    if (field.kind === 'src') {
      const img = document.createElement('img'); img.src = publicUrl(field.value); img.alt = 'Current image'; card.append(img);
    }
    card.append(element('small', (i + 1) + ' · ' + field.label));
    label.append(element('span', field.kind === 'text' ? field.value.trim().slice(0, 75) || 'Text' : field.label), input); card.append(label);
    card.dataset.search = (field.label + ' ' + field.value).toLowerCase();
    input.addEventListener('input', () => { dirty = true; $('#page-state').textContent = 'Unsaved changes'; });
    fields.set(field.id, input);
    return card;
  }));
  $('#revisions').replaceChildren(...page.revisions.map(revision => {
    const row = element('div', '', 'revision-row'), copy = element('div', 'Version ' + revision.version + ' · ' + revision.action);
    copy.append(element('small', new Date(revision.created).toLocaleString() + ' · ' + revision.actor));
    const button = element('button', 'Restore as draft'); button.type = 'button';
    button.onclick = () => { if (canLeave()) savePage('restore', revision.id); };
    row.append(copy, button); return row;
  }));
}
function values() { return Object.fromEntries([...fields].map(([id, input]) => [id, input.value])); }
async function savePage(action, revisionId) {
  if (busy) return;
  if (action === 'unpublish' && !confirm('Return this page to its original imported content? Your draft and history will be kept.')) return;
  busy = true; $('#page-form').inert = true;
  try {
    const page = await api('pages/' + current.id, { action, version: current.version, sourceHash: current.sourceHash, values: values(), revisionId });
    openPage(page); await loadPages();
    say(action === 'publish' ? 'Changes published to the site.' : action === 'unpublish' ? 'Original content restored.' : 'Draft saved.');
  } catch (error) { say(error.message, true); }
  finally { busy = false; $('#page-form').inert = false; }
}
async function switchTab(tab) {
  if (busy || !canLeave()) return;
  dirty = false;
  for (const name of ['pages', 'edit', 'media', 'activity']) $('#' + name + '-panel').hidden = name !== tab;
  document.querySelectorAll('[data-tab]').forEach(button => { if (button.dataset.tab === tab) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current'); });
  try {
    if (tab === 'pages') await loadPages();
    if (tab === 'media') await loadMedia();
    if (tab === 'activity') {
      const items = await api('activity');
      $('#activity-list').replaceChildren(...items.map(item => { const row = element('div', '', 'activity-row'), copy = element('div', item.action + ' · ' + item.target); copy.append(element('small', item.actor + ' · ' + new Date(item.created).toLocaleString())); row.append(copy); return row; }));
    }
  } catch (error) { say(error.message, true); }
}
async function signedIn(user) {
  if (!requestedSection) { location.replace(loginDestination); return; }
  const section=requestedSection;
  csrf = user.csrf; $('#account').textContent = user.email; const editor=user.role==='editor';document.querySelectorAll('#page-form button[value=publish],#page-form button[value=unpublish]').forEach(button=>button.hidden=editor);
  $('#login').hidden = true; $('#dashboard').hidden = false; $('#logout').hidden = false;
  history.replaceState(null, '', '/admin/'+section); await loadPages();
  if(section==='#media')await switchTab('media');
  if(section==='#activity')await switchTab('activity');
}
async function loadMedia() {
  const items = await api('media');
  $('#media-list').replaceChildren(...items.map(item => {
    const card = element('article', '', 'media-card');
    if (item.mime.startsWith('image/')) { const img = document.createElement('img'); img.src = item.url; img.alt = item.name; img.loading = 'lazy'; card.append(img); }
    const link = element('a', item.name); link.href = item.url; link.target = '_blank'; link.rel = 'noopener'; card.append(link);
    card.append(element('p', Math.ceil(item.bytes / 1024) + ' KB · ' + item.mime));
    const input = document.createElement('input'); input.readOnly = true; input.value = item.url; input.setAttribute('aria-label', 'Media path');
    const copy = element('button', 'Copy path'); copy.onclick = async () => { try { await navigator.clipboard.writeText(item.url); say('Media path copied.'); } catch { input.select(); say('Select and copy the media path.'); } };
    card.append(input, copy); return card;
  }));
}
$('#login-form').onsubmit = async event => {
  event.preventDefault(); const button = $('#login-submit'); button.disabled = true;
  try { await signedIn(await api(setup ? 'setup' : 'login', Object.fromEntries(new FormData(event.target)))); say('Signed in.'); }
  catch (error) { say(error.message, true); }
  finally { button.disabled = false; }
};
$('#logout').onclick = async () => { if (!canLeave()) return; try { await api('logout', {}); dirty = false; location.reload(); } catch (e) { say(e.message, true); } };
$('#page-search').oninput = drawPages;
$('#field-search').oninput = event => { const q = event.target.value.toLowerCase(); document.querySelectorAll('.field-card').forEach(card => card.hidden = !card.dataset.search.includes(q)); };
$('#back').onclick = () => switchTab('pages');
document.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => switchTab(button.dataset.tab));
$('#page-form').onsubmit = event => { event.preventDefault(); savePage(event.submitter.value); };
$('#preview').onclick = async () => {
  if (busy) return; busy = true; $('#page-form').inert = true;
  try { const result = await api('pages/' + current.id + '/preview', { values: values() }); $('#preview-dialog iframe').srcdoc = result.html; $('#preview-dialog').showModal(); }
  catch (error) { say(error.message, true); }
  finally { busy = false; $('#page-form').inert = false; }
};
$('#close-preview').onclick = () => $('#preview-dialog').close();
$('#upload-form').onsubmit = async event => {
  event.preventDefault(); const file = $('#upload').files[0]; if (!file) return;
  if (file.size > 10000000) { say('Choose a file smaller than 10 MB.', true); return; }
  const button = event.target.querySelector('button'); button.disabled = true;
  try {
    const content = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result.split(',')[1]); reader.onerror = reject; reader.readAsDataURL(file); });
    await api('media', { name: file.name, content }); event.target.reset(); await loadMedia(); say('File uploaded.');
  } catch (error) { say(error.message, true); }
  finally { button.disabled = false; }
};
window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
(async () => {
  try {
    const state = await api('session');
    if (state.user) await signedIn(state.user);
    else {
      setup = state.setupRequired;
      const token = new URLSearchParams(location.search).get('setup') || '';
      history.replaceState(null, '', '/admin/'+(requestedNext?'?next='+encodeURIComponent(loginDestination):'')+requestedSection);
      $('#login').hidden = false; $('#setup-help').hidden = !setup; $('#setup-token-label').hidden = !setup || !!token;
      $('#login-form').elements.token.value = token;
      $('#login-title').textContent = setup ? 'Create your administrator' : 'Sign in';
      $('#login-submit').textContent = setup ? 'Create administrator' : 'Sign in';
      if (setup) { $('#login-form').elements.password.minLength = 12; $('#login-form').elements.password.autocomplete = 'new-password'; }
      $('#password-help').hidden = !setup;
      $('#login-form').elements.email.focus();
    }
  } catch (error) { say(error.message, true); }
})();
