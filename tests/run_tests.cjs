// 链题复制 - Node 自动化测试（无第三方依赖）
// 运行：node tests/run_tests.cjs
'use strict';

const assert = require('node:assert');
const path = require('node:path');

let passed = 0;
let failed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (e) {
    failed++;
    failures.push(`${name}: ${e.message}`);
    console.log(`FAIL ${name}: ${e.message}`);
  }
}

// ---------- 通用假 DOM ----------

function makeElement(extra = {}) {
  return Object.assign({
    value: '',
    style: {},
    select() {},
    focus() {},
    disabled: false,
    textContent: '',
    checked: false,
    listeners: {},
    classes: new Set(),
    addEventListener(type, fn) { this.listeners[type] = fn; },
    classList: {
      add(c) { this._el.classes.add(c); },
      remove(c) { this._el.classes.delete(c); },
      toggle(c, on) { on ? this._el.classes.add(c) : this._el.classes.delete(c); },
      contains(c) { return this._el.classes.has(c); }
    },
    querySelector(selector) {
      if (selector === '.btn-text') return this._btnText;
      if (selector === '.button-arrow') return this._buttonArrow;
      return null;
    },
    _btnText: { textContent: '' },
    _buttonArrow: { textContent: '' },
    remove() {}
  }, extra, { _el: null });
}

function installPopupDom() {
  const els = {};
  for (const id of ['title-input', 'url-input', 'copy-btn', 'settings-link', 'toast',
    'copy-preview', 'char-count', 'shortcut-value', 'shortcut-help', 'page-state', 'repo-link']) {
    els[id] = makeElement();
    els[id].classList._el = els[id];
  }
  const radios = { current: 'title-url' };
  global.document = {
    getElementById: (id) => els[id] || null,
    querySelectorAll: () => global.document.querySelector('input[name="format"]'),
    querySelector(sel) {
      if (sel === 'input[name="format"]') {
        return ['title-url', 'url-only', 'markdown'].map((value) => ({ value, addEventListener(type, fn) { this.listeners = { [type]: fn }; } }));
      }
      if (sel === 'input[name="format"]:checked') return { value: radios.current };
      const m = sel.match(/value="([^"]+)"/);
      if (m) {
        return { set checked(v) { if (v) radios.current = m[1]; }, get checked() { return radios.current === m[1]; } };
      }
      return null;
    },
    createElement: () => makeElement(),
    body: { appendChild() {}, removeChild() {} },
    addEventListener() {},
    execCommand: () => true
  };
  global.window = { close() { global.__closed = (global.__closed || 0) + 1; } };
  Object.defineProperty(global, 'navigator', {
    configurable: true,
    writable: true,
    value: { userAgent: 'Chrome', clipboard: { writeText: async (t) => { global.__clipboard = t; } } }
  });
  return { els, radios };
}

function installChrome(tab, storageData = {}) {
  const calls = { badge: [], scripts: [], menuCreated: [], tabsCreated: [], storageSet: [] };
  global.chrome = {
    runtime: {
      onInstalled: { addListener(fn) { calls.onInstalled = fn; } },
      onStartup: { addListener(fn) { calls.onStartup = fn; } },
      getURL: (p) => `chrome-extension://test/${p}`,
      sendMessage: async () => ({ ok: true })
    },
    commands: {
      onCommand: { addListener(fn) { calls.onCommand = fn; } },
      getAll: async () => [{ name: 'copy-title-url', shortcut: 'Ctrl+Shift+Y' }]
    },
    contextMenus: {
      removeAll(cb) { cb && cb(); },
      create(opts) { calls.menuCreated.push(opts); },
      onClicked: { addListener(fn) { calls.onMenuClicked = fn; } }
    },
    tabs: {
      query: async () => (tab ? [tab] : []),
      create: (opts) => calls.tabsCreated.push(opts)
    },
    offscreen: {
      hasDocument: async () => false,
      createDocument: async () => {}
    },
    scripting: {
      executeScript: async (opts) => {
        calls.scripts.push(opts);
        return [{ result: true }];
      }
    },
    action: {
      setBadgeText: async (o) => { calls.badge.push(o.text); },
      setBadgeBackgroundColor: async () => {}
    },
    storage: {
      local: {
        get: async () => storageData,
        set: async (o) => { calls.storageSet.push(o); }
      }
    }
  };
  return calls;
}

(async () => {
  // ---------- popup.js：格式拼装 ----------
  const popup = require(path.join(__dirname, '..', 'popup.js'));

  await test('格式：标题＋网址（默认）', () => {
    assert.strictEqual(popup.buildText('title-url', '标题A', 'https://a.com/'), '标题A\nhttps://a.com/');
  });
  await test('格式：未知值回退为标题＋网址', () => {
    assert.strictEqual(popup.buildText('bogus', 'T', 'U'), 'T\nU');
  });
  await test('格式：仅网址', () => {
    assert.strictEqual(popup.buildText('url-only', 'T', 'https://a.com/?q=1&pn=92'), 'https://a.com/?q=1&pn=92');
  });
  await test('格式：Markdown', () => {
    assert.strictEqual(popup.buildText('markdown', '标题', 'https://a.com/'), '[标题](https://a.com/)');
  });
  await test('格式：长网址原样保留，不做删减', () => {
    const url = 'https://www.so.com/s?q=%E5%AE%B6%E5%BA%AD&pn=92&psid=7b1141383effae420ae5d2f4a42caa26&src=srp_paging';
    assert.strictEqual(popup.buildText('title-url', '家庭教育教什么?新浪博客_360搜索', url),
      '家庭教育教什么?新浪博客_360搜索\n' + url);
  });

  // ---------- popup.js：copyText ----------
  await test('copyText：现代剪贴板 API 成功', async () => {
    installPopupDom();
    global.navigator.clipboard.writeText = async (t) => { global.__clipboard = t; };
    assert.strictEqual(await popup.copyText('abc'), true);
    assert.strictEqual(global.__clipboard, 'abc');
  });
  await test('copyText：API 失败时回退 execCommand', async () => {
    installPopupDom();
    global.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
    assert.strictEqual(await popup.copyText('abc'), true);
  });
  await test('copyText：两种方式都失败返回 false', async () => {
    installPopupDom();
    global.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
    global.document.execCommand = () => { throw new Error('no'); };
    assert.strictEqual(await popup.copyText('abc'), false);
  });

  // ---------- popup.js：init 主流程 ----------
  await test('init：正常填充标题网址并可复制（默认格式）', async () => {
    const { els } = installPopupDom();
    const calls = installChrome({ id: 1, title: '网页标题X', url: 'https://x.com/' });
    await popup.init();
    assert.strictEqual(els['title-input'].value, '网页标题X');
    assert.strictEqual(els['url-input'].value, 'https://x.com/');
    assert.strictEqual(els['copy-btn'].disabled, false);
    await els['copy-btn'].listeners.click();
    assert.strictEqual(global.__clipboard, '网页标题X\nhttps://x.com/');
    assert.deepStrictEqual(calls.storageSet, [{ copyFormat: 'title-url' }]);
    assert.strictEqual(els['copy-btn'].classes.has('copied'), true);
  });
  await test('init：恢复上次保存的格式', async () => {
    const { els, radios } = installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'U' }, { copyFormat: 'url-only' });
    await popup.init();
    assert.strictEqual(radios.current, 'url-only');
    await els['copy-btn'].listeners.click();
    assert.strictEqual(global.__clipboard, 'U');
  });
  await test('init：非法保存值被忽略，使用默认格式', async () => {
    const { radios } = installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'U' }, { copyFormat: 'evil" onclick="x' });
    await popup.init();
    assert.strictEqual(radios.current, 'title-url');
  });
  await test('init：无标签页时禁用复制并提示', async () => {
    const { els } = installPopupDom();
    installChrome(null);
    await popup.init();
    assert.strictEqual(els['copy-btn'].disabled, true);
    assert.strictEqual(els.toast.textContent, '未获取到当前标签页');
  });
  await test('init：网址为空时不复制', async () => {
    const { els } = installPopupDom();
    global.__clipboard = 'sentinel';
    installChrome({ id: 1, title: 'T', url: 'https://x.com/' });
    await popup.init();
    els['url-input'].value = '   ';
    await els['copy-btn'].listeners.click();
    assert.strictEqual(global.__clipboard, 'sentinel');
    assert.strictEqual(els.toast.textContent, '网址为空，未复制');
  });
  await test('init：Markdown 格式标题为空时拦截', async () => {
    const { els, radios } = installPopupDom();
    global.__clipboard = 'sentinel';
    installChrome({ id: 1, title: 'T', url: 'U' });
    await popup.init();
    radios.current = 'markdown';
    els['title-input'].value = '';
    await els['copy-btn'].listeners.click();
    assert.strictEqual(global.__clipboard, 'sentinel');
    assert.strictEqual(els.toast.textContent, '标题为空，无法用 Markdown 格式');
  });
  await test('init：修改快捷键链接按浏览器内核跳转', async () => {
    const { els } = installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    global.navigator.userAgent = 'Edg/120.0';
    await popup.init();
    els['settings-link'].listeners.click();
    assert.deepStrictEqual(calls.tabsCreated, [{ url: 'edge://extensions/shortcuts' }]);
  });

  await test('init：仓库链接打开 GitHub 项目页', async () => {
    const { els } = installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    await popup.init();
    els['repo-link'].listeners.click();
    assert.deepStrictEqual(calls.tabsCreated, [{ url: 'https://github.com/yibeigen/lianti-copy' }]);
  });

  // ---------- background.js ----------
  const bgPath = path.join(__dirname, '..', 'background.js');

  await test('后台：buildText 拼接标题与网址', () => {
    installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'U' });
    const bg = require(bgPath);
    assert.strictEqual(bg.buildText('标题', 'https://a.com/'), '标题\nhttps://a.com/');
  });
  await test('后台：快捷键复制成功并显示绿色角标', async () => {
    installPopupDom();
    const calls = installChrome({ id: 7, title: '标题B', url: 'https://b.com/' });
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    await bg.copyActiveTab();
    assert.strictEqual(bg.getLastCopiedText(), '标题B\nhttps://b.com/');
    assert.strictEqual(calls.scripts.length, 0);
    assert.strictEqual(calls.badge[0], '✓');
  });
  await test('后台：无标签页显示失败角标', async () => {
    installPopupDom();
    const calls = installChrome(null);
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    await bg.copyActiveTab();
    assert.strictEqual(calls.scripts.length, 0);
    assert.strictEqual(calls.badge[0], '✕');
  });
  await test('后台：标签页缺少网址时不执行注入', async () => {
    installPopupDom();
    const calls = installChrome({ id: 1, title: 'T' });
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    await bg.copyActiveTab();
    assert.strictEqual(calls.scripts.length, 0);
    assert.strictEqual(calls.badge[0], '✕');
  });
  await test('后台：内部页面注入被拒绝时返回 false', async () => {
    installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'chrome://settings' });
    global.navigator.clipboard.writeText = async () => { throw new Error('worker denied'); };
    chrome.runtime.sendMessage = async () => ({ ok: false });
    chrome.scripting.executeScript = async () => { throw new Error('Cannot access'); };
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    assert.strictEqual(await bg.copyInPage(1, 'x'), false);
  });
  await test('后台：页面返回复制失败时不报成功', async () => {
    installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'https://a.com/' });
    global.navigator.clipboard.writeText = async () => { throw new Error('worker denied'); };
    chrome.scripting.executeScript = async () => [{ result: false }];
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    chrome.runtime.sendMessage = async () => ({ ok: false });
    await bg.copyActiveTab();
    assert.strictEqual(bg.getLastCopiedText(), '');
    assert.strictEqual(calls.badge[0], '✕');
  });
  await test('后台：未知快捷键命令被忽略', async () => {
    installPopupDom();
    let queried = 0;
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    chrome.tabs.query = async () => { queried++; return []; };
    delete require.cache[require.resolve(bgPath)];
    require(bgPath);
    await calls.onCommand('other-command');
    assert.strictEqual(queried, 0);
  });
  await test('后台：首次安装创建右键菜单并打开说明页', async () => {
    installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    delete require.cache[require.resolve(bgPath)];
    require(bgPath);
    calls.onInstalled({ reason: 'install' });
    assert.strictEqual(calls.menuCreated.length, 1);
    assert.strictEqual(calls.menuCreated[0].id, 'copy-title-url');
    assert.deepStrictEqual(calls.tabsCreated, [{ url: 'chrome-extension://test/help.html' }]);
  });
  await test('后台：浏览器更新时不重复打开说明页', async () => {
    installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    delete require.cache[require.resolve(bgPath)];
    require(bgPath);
    calls.onInstalled({ reason: 'update' });
    assert.strictEqual(calls.menuCreated.length, 1);
    assert.strictEqual(calls.tabsCreated.length, 0);
  });

  // ---------- 新增：预览、快捷键状态与复制回退 ----------
  await test('预览：随格式切换并统计字符', () => {
    const { els, radios } = installPopupDom();
    els['title-input'].value = '标题';
    els['url-input'].value = 'https://a.com/';
    popup.updatePreview();
    assert.strictEqual(els['copy-preview'].textContent, '标题\nhttps://a.com/');
    assert.strictEqual(els['char-count'].textContent, '17 个字符');
    radios.current = 'markdown';
    popup.updatePreview();
    assert.strictEqual(els['copy-preview'].textContent, '[标题](https://a.com/)');
  });
  await test('快捷键：显示浏览器实际绑定值', async () => {
    const { els } = installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'U' });
    assert.strictEqual(await popup.refreshShortcut(), 'Ctrl+Shift+Y');
    assert.strictEqual(els['shortcut-value'].textContent, 'Ctrl+Shift+Y');
  });
  await test('快捷键：未绑定时明确提示手动设置', async () => {
    const { els } = installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'U' });
    chrome.commands.getAll = async () => [{ name: 'copy-title-url', shortcut: '' }];
    assert.strictEqual(await popup.refreshShortcut(), '');
    assert.strictEqual(els['shortcut-value'].textContent, '未设置');
    assert.match(els['shortcut-help'].textContent, /Ctrl\+Shift\+Y/);
  });
  await test('快捷键：Mac 显示 Command 符号', () => {
    assert.strictEqual(popup.formatShortcut('Command+Shift+Y'), '⌘+Shift+Y');
  });
  await test('后台：离屏复制成功时无需注入网页', async () => {
    installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    global.navigator.clipboard.writeText = async () => { throw new Error('worker denied'); };
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    assert.strictEqual(await bg.copyTextReliably(1, 'T\nU'), true);
    assert.strictEqual(calls.scripts.length, 0);
  });
  await test('后台：离屏失败后回退网页注入', async () => {
    installPopupDom();
    const calls = installChrome({ id: 1, title: 'T', url: 'U' });
    global.navigator.clipboard.writeText = async () => { throw new Error('worker denied'); };
    chrome.runtime.sendMessage = async () => ({ ok: false });
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    assert.strictEqual(await bg.copyTextReliably(1, 'T\nU'), true);
    assert.strictEqual(calls.scripts.length, 1);
  });
  await test('后台：全部复制方式失败时返回 false', async () => {
    installPopupDom();
    installChrome({ id: 1, title: 'T', url: 'U' });
    global.navigator.clipboard.writeText = async () => { throw new Error('worker denied'); };
    chrome.runtime.sendMessage = async () => ({ ok: false });
    chrome.scripting.executeScript = async () => { throw new Error('denied'); };
    delete require.cache[require.resolve(bgPath)];
    const bg = require(bgPath);
    assert.strictEqual(await bg.copyTextReliably(1, 'T\nU'), false);
  });

  // ---------- 汇总 ----------
  console.log(`\n结果：${passed} 通过，${failed} 失败`);
  if (failures.length) console.log(failures.join('\n'));
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
