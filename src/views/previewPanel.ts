import * as vscode from 'vscode';
import { CONFIG_KEYS, EXTENSION_ID, POPUP_OPACITY_RANGE } from '../constants';
import { clamp } from '../util';
import type { Logger } from '../logger';
import { parsePreviewMessage } from './messages';
import { buildWebviewHtml } from './webviewHtml';

export interface PreviewContent {
	/** 预览对应的文件和章节，关闭时用于确认位置写回到正确的章节 */
	readonly fileId: string;
	readonly chapterIndex: number;
	readonly title: string;
	readonly text: string;
	readonly offset: number;
}

export interface PreviewHost {
	getContent(): PreviewContent | null;
	/** 面板关闭时回调，offset 为关闭前可视区域顶部的字符偏移 */
	onClosed(content: PreviewContent, offset: number): void;
	onOpened(): void;
}

/**
 * 章节预览面板：在编辑器旁边以长文形式展示当前章节，关闭时把滚动位置同步回状态栏。
 */
export class ChapterPreviewPanel implements vscode.Disposable {
	private panel: vscode.WebviewPanel | null = null;
	private isReady = false;
	private pendingContent: PreviewContent | null = null;
	private shownContent: PreviewContent | null = null;
	private lastOffset = 0;

	constructor(
		private readonly extensionUri: vscode.Uri,
		private readonly host: PreviewHost,
		private readonly logger: Logger,
	) {}

	isVisible(): boolean {
		return this.panel !== null;
	}

	toggle(): void {
		if (this.panel) {
			this.hide();
		} else {
			this.show();
		}
	}

	show(): void {
		const content = this.host.getContent();
		if (!content) {
			void vscode.window.showWarningMessage('请先加载文件并选择章节');
			return;
		}
		this.lastOffset = content.offset;
		this.shownContent = content;

		if (this.panel) {
			this.panel.title = `${content.title} - 章节预览`;
			this.post(content);
			return;
		}

		this.panel = this.createPanel(content.title);
		this.pendingContent = content;
		this.host.onOpened();
	}

	hide(): void {
		// 实际清理在 onDidDispose 中进行，保证用户手动关闭标签页时走同一条路径
		this.panel?.dispose();
	}

	dispose(): void {
		this.hide();
	}

	private createPanel(title: string): vscode.WebviewPanel {
		const mediaRoot = vscode.Uri.joinPath(this.extensionUri, 'media');
		const panel = vscode.window.createWebviewPanel(
			'thiefReaderChapterPreview',
			`${title} - 章节预览`,
			{ viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
			{ enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [mediaRoot] },
		);
		const webview = panel.webview;
		webview.html = buildWebviewHtml({
			title: '章节预览',
			cspSource: webview.cspSource,
			styleUri: webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'preview.css')).toString(),
			scriptUri: webview.asWebviewUri(vscode.Uri.joinPath(mediaRoot, 'preview.js')).toString(),
			body: PREVIEW_BODY,
		});
		webview.onDidReceiveMessage(raw => this.handleMessage(raw));
		panel.onDidDispose(() => this.handleDisposed());
		return panel;
	}

	private handleMessage(raw: unknown): void {
		const message = parsePreviewMessage(raw);
		if (!message) {
			this.logger.warn('忽略无法识别的预览消息');
			return;
		}
		switch (message.type) {
			case 'ready':
				this.isReady = true;
				if (this.pendingContent) {
					this.post(this.pendingContent);
					this.pendingContent = null;
				}
				break;
			case 'hide':
				this.hide();
				break;
			case 'scrollPositionChanged':
				this.lastOffset = Math.max(0, Math.floor(message.charOffset));
				break;
			case 'popupOpacityChanged':
				void this.savePopupOpacity(message.value);
				break;
		}
	}

	private post(content: PreviewContent): void {
		if (!this.panel || !this.isReady) {
			this.pendingContent = content;
			return;
		}
		void this.panel.webview.postMessage({
			type: 'updateChapterPreview',
			data: { chapterTitle: content.title, fullContent: content.text, currentOffset: content.offset },
			popupTextOpacity: this.popupOpacity(),
		});
	}

	private handleDisposed(): void {
		const shown = this.shownContent;
		this.panel = null;
		this.isReady = false;
		this.pendingContent = null;
		this.shownContent = null;
		if (shown) {
			this.host.onClosed(shown, this.lastOffset);
		}
	}

	private popupOpacity(): number {
		const value = vscode.workspace.getConfiguration(EXTENSION_ID).get<number>(CONFIG_KEYS.popupTextOpacity, POPUP_OPACITY_RANGE.max);
		return clamp(value, POPUP_OPACITY_RANGE.min, POPUP_OPACITY_RANGE.max);
	}

	private async savePopupOpacity(value: number): Promise<void> {
		const opacity = clamp(Math.round(value), POPUP_OPACITY_RANGE.min, POPUP_OPACITY_RANGE.max);
		try {
			await vscode.workspace.getConfiguration(EXTENSION_ID)
				.update(CONFIG_KEYS.popupTextOpacity, opacity, vscode.ConfigurationTarget.Global);
		} catch (error) {
			this.logger.error('保存弹窗透明度失败', error);
		}
	}
}

const PREVIEW_BODY = `
	<main class="container">
		<header class="header">
			<div class="header-top">
				<h1 class="chapter-title" id="chapterTitle">正在加载章节...</h1>
				<button class="close-button" id="closeButton" type="button" title="关闭预览" aria-label="关闭预览">✕</button>
			</div>
			<div class="opacity-control">
				<label for="popup-opacity-slider">文字透明度: <span id="popup-opacity-value">100</span>%</label>
				<input type="range" id="popup-opacity-slider" class="popup-opacity-slider" min="10" max="100" value="100" step="5">
			</div>
		</header>
		<section class="content-wrapper" id="contentWrapper" aria-labelledby="chapterTitle">
			<div class="position-marker" id="positionMarker"></div>
			<article class="content" id="content"><div class="loading">正在加载章节内容...</div></article>
		</section>
		<footer class="footer">📖 滚动阅读整章内容 • Shift+Space 切换显示 • ESC 关闭</footer>
	</main>`;
