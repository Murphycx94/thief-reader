# thief-reader - Claude 助手指南

## 项目概述

这是一个 VSCode 阅读插件，允许用户在状态栏中隐蔽地阅读 PDF、TXT、EPUB 文件以及粘贴的文本内容。

## 交互语言说明

**请务必使用中文与用户交互**

## 架构理解

### 核心文件结构

TypeScript（strict），源码在 `src/`，编译输出到 `out/`（入口 `out/src/extension.js`）。

- **`src/extension.ts`** - 入口：创建控制器、注册命令和侧边栏
- **`src/parsers/`** - 纯函数：`encoding.ts`（UTF-8/UTF-16/GB18030）、`chapters.ts`（章节识别与兜底分段，`chapterText` 是偏移量的唯一依据）、`html.ts`、`pdf.ts`、`epub.ts`、`index.ts`（`loadDocument`）
- **`src/reader/session.ts`** - 不可变阅读状态 `SessionState` 及纯函数 reducer（翻页、切章、切文件）
- **`src/reader/readerController.ts`** - 协调状态栏、保存（防抖）、懒加载解析、预览面板，实现 `SidebarActions`
- **`src/storage/`** - `records.ts`（持久化记录校验）、`storage.ts`（globalState + 粘贴全文文件）、`migration.ts` + `legacyChapters.ts`（旧版进度迁移，`legacyChapters.ts` 不要修改）
- **`src/views/`** - 侧边栏、章节预览面板、`webviewHtml.ts`（CSP + nonce）、`messages.ts`（webview 消息校验）
- **`media/`** - webview 前端 CSS/JS，动态内容只能用 `textContent` 渲染
- **`test/unit/`** - node:test 单元测试；`test/suite/` - VSCode 集成测试

### 约定

- 修改章节切分规则时必须递增 `constants.ts` 中的 `CHAPTER_SCHEMA`，旧进度才会迁移
- webview HTML 只能是静态内容，数据通过 postMessage 传递，消息须在 `messages.ts` 校验
- 日志用 `Logger`（输出面板），不要用 `console`

## 核心功能

### 文件支持
- PDF 文件解析和阅读
- TXT 纯文本文件阅读
- EPUB 电子书阅读
- 剪贴板文本内容阅读

### 阅读特性
- 状态栏显示阅读内容
- 章节预览弹窗
- 位置记忆功能
- 多文件管理
- 透明度调节

### 快捷操作
- `Alt + 左/右方向键`：翻页（显示长度的 80%，即 64 字符）
- `Alt + Shift + 左/右`：上一章 / 下一章
- `Shift + 空格`：显示/隐藏内容

## 技术依赖

- `pdf-parse` - PDF 文件解析
- `epub2` - EPUB 文件解析
- `iconv-lite` - GBK / UTF-16 解码
- VSCode Extension API - 插件框架

## 开发注意事项

1. **仅支持纯文本内容**，不支持图片显示
2. 所有数据使用 VSCode 的全局存储进行持久化
3. 文件状态会实时检测（正常/缺失/错误）
4. 支持重复文件检测和重新加载

## 调试和测试

项目配置了完整的调试环境：
- `.vscode/launch.json` - 调试配置（启动前自动 `npm run compile`）
- `tsconfig.json` - TypeScript 配置
- `eslint.config.mjs` - 代码规范配置（typescript-eslint）

常用命令：`npm run compile`、`npm run lint`、`npm run test:unit`、`npm run coverage`、`npm test`（集成测试）

## 当前状态

版本：0.0.10，已从单文件 JS 重构为 TypeScript 模块化结构（见 CHANGELOG「未发布」）。

## Claude 助手使用指南

在与用户交互时，请：

1. **始终使用中文回复**
2. 参考本文档和 README.md 了解功能细节
3. 在修改代码前先阅读相关文件
4. 优先使用 TodoWrite 工具规划任务
5. 保持代码简洁，避免过度工程化
6. 遵循项目现有的代码风格

## 常见问题解决

- PDF 图片不显示：这是正常行为，仅提取文本内容
- 复杂排版混乱：PDF 复杂排版可能导致文本顺序问题
- 大文件加载慢：超过 10MB 的文件可能需要更长时间

请根据用户需求，使用中文提供相应的技术支持和功能改进。