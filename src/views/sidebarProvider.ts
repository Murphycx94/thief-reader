import * as vscode from 'vscode';
import type { Logger } from '../logger';
import type { FileStatus, FileType } from '../types';
import { parseSidebarMessage } from './messages';
import { buildWebviewHtml } from './webviewHtml';

export interface SidebarFileItem {
	readonly id: string;
	readonly name: string;
	readonly type: FileType;
	readonly status: FileStatus;
}

export interface SidebarViewModel {
	readonly files: readonly SidebarFileItem[];
	readonly currentFileId: string | null;
	/** 章节列表标识，变化时才重新发送章节标题 */
	readonly chaptersKey: string;
	readonly chapterTitles: readonly string[];
	readonly activeChapter: number | null;
	readonly opacity: number;
}

export interface SidebarActions {
	pickFile(): Promise<void>;
	selectFile(fileId: string): Promise<void>;
	selectChapter(index: number): void;
	removeFile(fileId: string): void;
	loadPaste(content: string): void;
	setOpacity(value: number): void;
	cleanupMissingFiles(): void;
}

/**
 * 侧边栏：静态页面 + 状态消息。动态内容只通过 postMessage 传递，由前端用 textContent 渲染。
 */
export class SidebarProvider implements vscode.WebviewViewProvider {
	private view: vscode.WebviewView | null = null;
	private sentChaptersKey: string | null = null;

	constructor(
		private readonly extensionUri: vscode.Uri,
		private readonly actions: SidebarActions,
		private readonly getViewModel: () => SidebarViewModel,
		private readonly logger: Logger,
	) {}

	resolveWebviewView(view: vscode.WebviewView): void {
		this.view = view;
		this.sentChaptersKey = null;
		const mediaRoot = vscode.Uri.joinPath(this.extensionUri, 'media');
		const webview = view.webview;

		webview.options = { enableScripts: true, localResourceRoots: [mediaRoot] };
		webview.html = buildWebviewHtml({
			title: 'thief-reader',
			cspSource: webview.cspSource,
			styleUri: webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'sidebar.css')).toString(),
			scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'sidebar.js')).toString(),
			body: SIDEBAR_BODY,
		});

		webview.onDidReceiveMessage(raw => {
			this.handleMessage(raw).catch(error => this.logger.error('处理侧边栏消息失败', error));
		});
		view.onDidDispose(() => {
			this.view = null;
		});
	}

	/** 把最新状态推送到侧边栏 */
	render(): void {
		if (!this.view) {
			return;
		}
		const model = this.getViewModel();
		const includeChapters = model.chaptersKey !== this.sentChaptersKey;
		this.sentChaptersKey = model.chaptersKey;
		void this.view.webview.postMessage({
			command: 'state',
			files: model.files,
			currentFileId: model.currentFileId,
			chaptersKey: model.chaptersKey,
			chapterTitles: includeChapters ? model.chapterTitles : undefined,
			activeChapter: model.activeChapter,
			opacity: model.opacity,
		});
	}

	private async handleMessage(raw: unknown): Promise<void> {
		const message = parseSidebarMessage(raw);
		if (!message) {
			this.logger.warn('忽略无法识别的侧边栏消息');
			return;
		}
		switch (message.command) {
			case 'ready':
				this.sentChaptersKey = null;
				this.render();
				return;
			case 'pickFile':
				return this.actions.pickFile();
			case 'selectFile':
				return this.actions.selectFile(message.fileId);
			case 'selectChapter':
				return this.actions.selectChapter(message.index);
			case 'removeFile':
				return this.actions.removeFile(message.fileId);
			case 'loadPaste':
				return this.actions.loadPaste(message.content);
			case 'setOpacity':
				return this.actions.setOpacity(message.value);
			case 'cleanupMissingFiles':
				return this.actions.cleanupMissingFiles();
		}
	}
}

const SIDEBAR_BODY = `
	<header class="header"><h1 class="title">📖 thief-reader</h1></header>
	<main>
		<section class="section" aria-labelledby="files-heading">
			<h2 class="section-title" id="files-heading">文件管理</h2>
			<div class="actions">
				<button class="btn-primary" id="pick-file" type="button">选择文件 (PDF/TXT/EPUB)</button>
				<button class="btn-secondary" id="cleanup" type="button">清理失效文件</button>
			</div>
			<ul id="file-list" class="item-list" aria-label="文件列表"></ul>
			<p id="file-empty" class="empty-state">暂无文件，请点击上方按钮选择 PDF、TXT 或 EPUB 文件</p>
		</section>

		<section class="section" aria-labelledby="paste-heading">
			<h2 class="section-title" id="paste-heading">粘贴文本内容</h2>
			<textarea id="paste-textarea" class="paste-textarea" placeholder="将文本内容粘贴到这里..." aria-labelledby="paste-heading"></textarea>
			<button class="btn-primary" id="load-paste" type="button">加载粘贴内容</button>
		</section>

		<section class="section" aria-labelledby="settings-heading">
			<h2 class="section-title" id="settings-heading">设置</h2>
			<label class="setting-label" for="opacity-slider">状态栏文字区域透明度: <span id="opacity-value">100</span>%</label>
			<input type="range" id="opacity-slider" class="opacity-slider" min="5" max="100" value="100" step="5">
		</section>

		<section class="section" aria-labelledby="chapters-heading">
			<h2 class="section-title" id="chapters-heading">章节列表</h2>
			<ul id="chapter-list" class="item-list" aria-label="章节列表"></ul>
			<p id="chapter-empty" class="empty-state">请先选择一个文件或粘贴文本内容</p>
		</section>
	</main>`;
