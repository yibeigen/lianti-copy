// 仅供扩展后台在快捷键/右键复制时调用的隐藏文档。
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.type !== 'copy-text' || typeof message.text !== 'string') return false;

  (async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = message.text;
      document.body.appendChild(ta);
      try {
        ta.focus();
        ta.select();
        return document.execCommand('copy');
      } catch (e2) {
        return false;
      } finally {
        ta.remove();
      }
    }
  })().then((ok) => sendResponse({ ok })).catch(() => sendResponse({ ok: false }));

  return true;
});
