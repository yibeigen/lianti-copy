<p align="center">
  <img src="icons/brand-128.png" alt="链题复制图标" width="96" height="96">
</p>

# 链题复制

> 网页标题和网址，一次复制。

一个本地运行的 Chrome / Edge（Manifest V3）浏览器扩展。点击图标即可复制当前网页标题和完整网址，也可使用快捷键或右键菜单。

## 功能

- 默认复制：`标题` 换行 `完整网址`，适合微信、QQ 和文档。
- 支持仅网址、Markdown（`[标题](网址)`）格式。
- 标题和网址可在复制前修改，实时显示复制预览。
- 自动记住上次选择的格式。
- 快捷键与右键菜单固定复制“标题＋网址”。
- 读取并显示浏览器实际绑定的快捷键，未绑定时明确提示。
- 复制后显示成功／失败状态。
- 本地运行，不主动联网，不上传网页信息，不读取剪贴板历史。

## 安装与使用

1. 打开 `edge://extensions`（Chrome 为 `chrome://extensions`），开启“开发人员模式”，点击“加载解压缩的扩展”，选择本仓库根目录（包含 `manifest.json` 的目录）。

   ![在扩展管理页点击“加载解压缩的扩展”](docs/images/install.png)

2. 打开任意普通网页，点击工具栏中的“链题复制”图标，选择格式并确认预览，然后点击“复制标题 + 网址”。

   ![在弹窗中选择格式并复制](docs/images/copy.png)

建议将插件固定到浏览器工具栏。修改本地源码后，请在扩展管理页点击“重新加载／刷新”，再重新打开弹窗。

## 快捷键

新安装的建议快捷键：

- Windows / Linux：`Ctrl + Shift + Y`
- macOS：`Command + Shift + Y`

浏览器可能未自动绑定，也可能保留旧版本设置。请点击弹窗中的“去设置”，在浏览器快捷键管理页中确认或修改。快捷键被其他软件占用时，本扩展无法代替浏览器解决冲突。

快捷键和右键菜单固定复制默认格式；需要“仅网址”或 Markdown 时，请使用弹窗。

## 复制示例

```text
家庭教育教什么?新浪博客_360搜索
https://www.so.com/s?q=...
```

Markdown：

```text
[家庭教育教什么?新浪博客_360搜索](https://www.so.com/s?q=...)
```

网址原样保留，不默认删除查询参数或追踪参数。

## 隐私

插件只在你主动操作时处理当前标签页的标题和网址。不会上传、出售或共享这些数据，不读取剪贴板历史，不保存复制记录。

详见 [`PRIVACY.md`](PRIVACY.md)。

### 权限用途

| 权限 | 用途 |
|---|---|
| `activeTab` | 主动操作时读取当前标签页标题和网址 |
| `clipboardWrite` | 将文本写入系统剪贴板，不读取剪贴板 |
| `scripting` | 剪贴板接口不可用时，回退为当前页面内复制 |
| `storage` | 仅保存上次选择的复制格式 |
| `contextMenus` | 创建“复制标题和网址”右键菜单 |
| `offscreen` | 旧版 Chromium 中使用扩展自己的离屏文档复制，减少页面注入依赖 |

未申请 `tabs`、`history`、`cookies` 或 `<all_urls>` 权限。`chrome.tabs.query` 的当前标签页临时访问来自 `activeTab`，不需要单独的 `tabs` 权限。

## 项目结构

```text
manifest.json          扩展配置
popup.*                弹窗界面、预览和交互
background.js          快捷键、右键菜单和剪贴板回退
offscreen.*            旧版 Chromium 的离屏复制支持
help.html              首次安装的使用说明
icons/                 正式图标与 SVG 源文件
tests/                 自动化测试和人工测试清单
tools/render_icons.py  PNG 图标生成脚本
docs/                  发布文档与使用截图
```

## 自动化测试

无需第三方 npm 依赖：

```bash
node tests/run_tests.cjs
```

测试覆盖格式拼装、预览、异常分支、快捷键状态、离屏复制与失败回退。模拟测试不能替代真实浏览器中的安装、系统剪贴板和兼容性实测。

## 开源与发布

本项目采用 [MIT License](LICENSE)，版权署名为 `yibeigen`。

- 项目仓库：https://github.com/yibeigen/lianti-copy
- 问题反馈：https://github.com/yibeigen/lianti-copy/issues

## 浏览器兼容性

目标平台为支持 Manifest V3 的桌面版 Chrome / Edge。其他 Chromium 浏览器及浏览器内部页面、PDF 等受限场景，以实际测试为准，不作未经验证的兼容保证。
