// 链题复制 - 后台脚本（MV3 service worker）
// 快捷键与右键菜单固定复制“标题＋网址”；弹窗支持选择其他格式。

const CONTEXT_ID = 'copy-title-url';
let lastCopiedText = '';
let creatingOffscreen = null;

function buildText(title, url) {
  return `${title}\n${url}`;
}

chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_ID,
      title: '复制标题和网址',
      contexts: ['page', 'selection', 'link', 'image', 'video', 'audio']
    });
  });
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('help.html') });
  }
});

chrome.runtime.onStartup.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_ID,
      title: '复制标题和网址',
      contexts: ['page', 'selection', 'link', 'image', 'video', 'audio']
    });
  });
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'copy-title-url') {
    copyActiveTab().catch(() => flashBadge('✕', '#dc2626'));
  }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_ID && tab) {
    copyTabTitleUrl(tab).catch(() => flashBadge('✕', '#dc2626'));
  }
});

// 仅离屏文档处理本扩展内部复制请求。

async function copyActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tabs && tabs[0]) {
      await copyTabTitleUrl(tabs[0]);
    } else {
      await flashBadge('✕', '#dc2626');
    }
  } catch (e) {
    await flashBadge('✕', '#dc2626');
  }
}

async function copyTabTitleUrl(tab) {
  if (!tab || !tab.url) {
    await flashBadge('✕', '#dc2626');
    return false;
  }
  const text = buildText(tab.title || '', tab.url);
  const ok = await copyTextReliably(tab.id, text);
  if (ok) {
    lastCopiedText = text;
    await flashBadge('✓', '#16a34a');
  } else {
    await flashBadge('✕', '#dc2626');
  }
  return ok;
}

async function copyTextReliably(tabId, text) {
  // 较新的 Chromium 已支持在扩展 service worker 中使用剪贴板 API。
  try {
    if (globalThis.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    // 继续尝试兼容方案。
  }

  // 兼容旧版 Chromium：在扩展自己的离屏页面中写入，不依赖网页权限。
  try {
    if (await copyViaOffscreen(text)) return true;
  } catch (e) {
    // 离屏文档不可用时，再尝试原页面注入方案。
  }
  return copyInPage(tabId, text);
}

async function ensureOffscreenDocument() {
  if (!chrome.offscreen || !chrome.offscreen.createDocument) {
    throw new Error('offscreen unavailable');
  }
  if (chrome.offscreen.hasDocument && await chrome.offscreen.hasDocument()) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['CLIPBOARD'],
      justification: '快捷键或右键操作时写入系统剪贴板'
    }).finally(() => { creatingOffscreen = null; });
  }
  await creatingOffscreen;
}

async function copyViaOffscreen(text) {
  await ensureOffscreenDocument();
  const response = await chrome.runtime.sendMessage({ type: 'copy-text', text });
  return !!(response && response.ok);
}

async function copyInPage(tabId, text) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: (content) => {
        const ta = document.createElement('textarea');
        ta.value = content;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        try {
          ta.focus();
          ta.select();
          return document.execCommand('copy');
        } catch (e) {
          return false;
        } finally {
          ta.remove();
        }
      },
      args: [text]
    });
    return !!(results && results[0] && results[0].result === true);
  } catch (e) {
    return false;
  }
}

async function flashBadge(text, color) {
  try {
    await chrome.action.setBadgeText({ text });
    await chrome.action.setBadgeBackgroundColor({ color });
    setTimeout(() => {
      Promise.resolve(chrome.action.setBadgeText({ text: '' })).catch(() => {});
    }, 1800);
  } catch (e) {
    // 复制结果不受角标失败影响。
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    buildText,
    copyInPage,
    copyViaOffscreen,
    copyTextReliably,
    copyTabTitleUrl,
    copyActiveTab,
    getLastCopiedText: () => lastCopiedText
  };
}
