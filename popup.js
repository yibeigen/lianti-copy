// 链题复制 - 弹窗逻辑（MV3，本地运行，无主动网络请求）

const FORMAT_KEY = 'copyFormat';
const COMMAND_NAME = 'copy-title-url';
const REPO_URL = 'https://github.com/yibeigen/lianti-copy';
const VALID_FORMATS = new Set(['title-url', 'url-only', 'markdown']);
let currentTab = null;

function buildText(format, title, url) {
  if (format === 'url-only') return url;
  if (format === 'markdown') return `[${title}](${url})`;
  return `${title}\n${url}`;
}

function selectedFormat() {
  const radio = document.querySelector('input[name="format"]:checked');
  return radio ? radio.value : 'title-url';
}

function updatePreview() {
  const title = document.getElementById('title-input').value.trim();
  const url = document.getElementById('url-input').value.trim();
  const text = buildText(selectedFormat(), title, url);
  document.getElementById('copy-preview').textContent = text || '暂无可复制内容';
  document.getElementById('char-count').textContent = `${text.length} 个字符`;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch (e2) {
      ok = false;
    } finally {
      ta.remove();
    }
    return ok;
  }
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => toast.classList.remove('show'), 2200);
}

function formatShortcut(shortcut) {
  if (!shortcut) return '';
  return shortcut.replace(/Command/g, '⌘').replace(/MacCtrl/g, 'Ctrl').replace(/\+/g, '+');
}

async function refreshShortcut() {
  const value = document.getElementById('shortcut-value');
  const help = document.getElementById('shortcut-help');
  try {
    const commands = await chrome.commands.getAll();
    const command = commands.find((item) => item.name === COMMAND_NAME);
    const shortcut = command && command.shortcut;
    value.textContent = formatShortcut(shortcut) || '未设置';
    value.classList.toggle('unset', !shortcut);
    help.hidden = !!shortcut;
    help.textContent = '未绑定。点右上角“设置”，手动输入 Ctrl+Shift+Y。';
    return shortcut || '';
  } catch (e) {
    value.textContent = '未设置';
    value.classList.add('unset');
    help.hidden = false;
    help.textContent = '点右上角“设置”，手动绑定 Ctrl+Shift+Y。';
    return '';
  }
}

function openShortcutSettings() {
  try {
    const scheme = /Edg\//.test(navigator.userAgent) ? 'edge' : 'chrome';
    chrome.tabs.create({ url: `${scheme}://extensions/shortcuts` });
  } catch (e) {
    showToast('请打开扩展管理页，在“键盘快捷键”中设置', true);
  }
}

function openRepo() {
  try {
    chrome.tabs.create({ url: REPO_URL });
  } catch (e) {
    showToast('无法打开仓库链接', true);
  }
}

async function loadSavedFormat() {
  try {
    const saved = await chrome.storage.local.get(FORMAT_KEY);
    const value = saved[FORMAT_KEY];
    if (VALID_FORMATS.has(value)) {
      document.querySelector(`input[name="format"][value="${value}"]`).checked = true;
    }
  } catch (e) {
    // 设置不可用时保持默认格式。
  }
}

function showUnavailable() {
  document.getElementById('title-input').value = '';
  document.getElementById('url-input').value = '';
  document.getElementById('copy-btn').disabled = true;
  document.getElementById('page-state').style.display = 'block';
  document.getElementById('copy-preview').textContent = '当前页面暂不可用';
  document.getElementById('char-count').textContent = '0 个字符';
  showToast('未获取到当前标签页', true);
}

async function init() {
  const titleInput = document.getElementById('title-input');
  const urlInput = document.getElementById('url-input');
  const copyBtn = document.getElementById('copy-btn');
  const formatInputs = Array.from(document.querySelectorAll('input[name="format"]'));

  document.getElementById('settings-link').addEventListener('click', openShortcutSettings);
  const repoLink = document.getElementById('repo-link');
  if (repoLink) repoLink.addEventListener('click', openRepo);
  titleInput.addEventListener('input', updatePreview);
  urlInput.addEventListener('input', updatePreview);
  formatInputs.forEach((radio) => radio.addEventListener('change', () => {
    updatePreview();
    try { chrome.storage.local.set({ [FORMAT_KEY]: selectedFormat() }); } catch (e) { /* 不影响复制 */ }
  }));

  await refreshShortcut();
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tabs && tabs[0];
  } catch (e) {
    currentTab = null;
  }

  if (!currentTab || !currentTab.url) {
    showUnavailable();
    return;
  }

  titleInput.value = currentTab.title || '';
  urlInput.value = currentTab.url;
  document.getElementById('page-state').style.display = 'none';
  copyBtn.disabled = false;
  await loadSavedFormat();
  updatePreview();

  copyBtn.addEventListener('click', async () => {
    const format = selectedFormat();
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    if (!url) {
      showToast('网址为空，未复制', true);
      return;
    }
    if (format === 'markdown' && !title) {
      showToast('标题为空，无法用 Markdown 格式', true);
      return;
    }

    copyBtn.disabled = true;
    const text = buildText(format, title, url);
    const ok = await copyText(text);
    copyBtn.disabled = false;
    if (!ok) {
      showToast('复制失败，请重试', true);
      return;
    }

    try { await chrome.storage.local.set({ [FORMAT_KEY]: format }); } catch (e) { /* 忽略设置失败 */ }
    copyBtn.classList.add('copied');
    copyBtn.querySelector('.btn-text').textContent = '已复制';
    copyBtn.querySelector('.button-arrow').textContent = '✓';
    showToast('已复制到剪贴板');
    setTimeout(() => window.close(), 1000);
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { buildText, copyText, init, refreshShortcut, formatShortcut, updatePreview };
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', init);
}
