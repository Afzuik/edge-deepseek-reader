# 墨读 · DeepSeek 阅读助手

一款为 Microsoft Edge 原生沉浸式阅读器（`read://`）设计的 Manifest V3 扩展。保留 Edge 阅读器的正文提取能力，并增加 DeepSeek 翻译、双语对照、阅读排版和自定义 CSS。

## 功能

- DeepSeek 全文翻译：按段落分批请求、显示进度、支持取消和重新翻译
- 双语对照与原文恢复，列表中的译文与原文共用一个项目符号
- 翻译链接、加粗等嵌套标签中的文字，保留行内代码与链接地址
- 六级标题、原文小节、提示框、分隔线、粗体和行内代码排版
- 字号、行间距、段落间距、正文宽度调整
- 系统字体、宋体、黑体、楷体和自定义 `font-family`
- 米白、纯白、羊皮纸、护眼绿和深色主题
- 自定义 CSS 与设置本地持久化
- DeepSeek API Key 本地保存、替换和清除

## 安装

### 使用 GitHub Release 安装包

前往 [Releases](https://github.com/Afzuik/edge-deepseek-reader/releases/latest)，下载对应版本的安装包。

**CRX 安装包：**

1. 下载 `ink-reader-v*.crx`。
2. 打开 `edge://extensions`，开启“开发人员模式”。
3. 将 CRX 文件拖入扩展管理页，并确认安装。

浏览器可能拦截来自第三方站点的 CRX。如果遇到限制，请使用下面的 ZIP 安装方式；要获得扩展商店的点击即装体验，需要上架 Microsoft Edge 加载项。

**ZIP 安装包：**

1. 下载并解压 `ink-reader-v*.zip`。
2. 打开 `edge://extensions`，开启“开发人员模式”。
3. 点击“加载解压缩的扩展”，选择解压后的目录。
4. 在扩展菜单中将“墨读 · DeepSeek 阅读助手”固定到工具栏。

### 从源码安装

需要 Git；只有重新构建安装包时才需要 Node.js 20 或更高版本。

```bash
git clone https://github.com/Afzuik/edge-deepseek-reader.git
```

1. 打开 `edge://extensions`。
2. 开启“开发人员模式”。
3. 点击“加载解压缩的扩展”。
4. 选择刚才克隆的 `edge-deepseek-reader` 目录。
5. 在扩展菜单中将“墨读 · DeepSeek 阅读助手”固定到工具栏。

也可以先构建，再选择 `dist/` 目录：

```bash
npm run check
npm test
npm run build
```

## 使用

1. 在 Edge 中打开文章并进入沉浸式阅读器，地址应以 `read://` 开头。
2. 点击工具栏中的“墨读”图标。
3. 展开“DeepSeek 设置”，填写 API Key，模型保持 `deepseek-chat`，然后保存。
4. 根据需要调整排版、主题或自定义 CSS，点击“翻译全文”。

如需从英文翻译成中文，建议先通过 Edge 原生翻译菜单显示英文原文，避免对 Edge 的机器翻译结果进行二次翻译。

### 译文检查与恢复

从旧版升级时，在 `edge://extensions` 中重新加载扩展，然后刷新已打开的阅读器页面。若 Edge 自带翻译已改变代码位置，墨读会尝试按正文空位恢复行内代码。无法确定位置时，建议先在 Edge 选择“显示原文”，再从原始文章重新进入阅读器。

若响应漏段、错置标记，或中译时仍有整段英文，墨读会把可疑段落再提交一次。这可能产生额外的 API 用量。再次失败的段落保留原文，面板会报告数量。点击“恢复原文”可撤销本次翻译。

### 自定义 CSS

CSS 直接作用于 Edge 阅读器的正文框架，可使用 `p`、`h1`、`pre`、`#contentContainer` 等选择器。阅读器已有部分高优先级规则，必要时可提高选择器 specificity。

```css
#contentContainer p {
  text-align: justify;
}

#mainContentTitle {
  color: #9a5b22 !important;
  letter-spacing: 0.04em;
}

#contentContainer pre {
  border-left: 4px solid #8b5e34;
}
```

## 权限说明

- `tabs`：识别当前标签页是否为 Edge 原生阅读器。
- `debugger`：向 `read://` 页面注入控制面板、应用正文样式并转发翻译消息。普通内容脚本通道不能用于该协议。
- `storage`：保存排版设置和 DeepSeek API Key。
- `https://api.deepseek.com/*`：由扩展后台直接调用 DeepSeek。

点击扩展后，Edge 显示“已开始调试此浏览器”属于该接口的正常提示。其他调试工具占用同一标签页时，需要先断开其调试连接。

API Key 仅保存在扩展的 `chrome.storage.local` 中，不会随源码上传。正文仅在点击翻译后由扩展后台发送给 DeepSeek。

## 开发与验证

```bash
npm run check
npm test
npm run build
```

`npm test` 使用独立的 Edge 临时配置和模拟 API 响应，无需 API Key。可通过环境变量 `EDGE_BIN` 指定 Edge 可执行文件。

项目无运行时 npm 依赖。主要文件：

```text
manifest.json       扩展清单
src/background.js   调试桥接、DeepSeek 请求、分批与本地存储
src/reader.js       阅读面板、排版、双语翻译和原文恢复
src/reader.css      面板样式
scripts/build.js    构建到 dist/
```

v1.0.1 在 Edge 沉浸式阅读器中使用 DeepSeek API 实测了 [LearnCpp 第 0.2 节](https://www.learncpp.com/cpp-tutorial/introduction-to-programming-languages/)。面板报告 85 段译出，抽查了双语列表、链接文字、加粗术语及行内代码的位置。测试中的 C++ 表达式 `a = b * 2 + 5;` 在原文和译文中均显示在对应句内。

自动化测试另行覆盖漏段重试、错误标记、双语切换、恢复原文和 501 段长文。

## 许可证

[MIT](LICENSE)
