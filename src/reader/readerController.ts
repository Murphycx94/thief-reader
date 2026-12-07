import { promises as fs } from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
	CONFIG_KEYS, CONTEXT_HAS_CONTENT, EXTENSION_ID, MAX_PASTE_LENGTH, OPACITY_RANGE, SAVE_DEBOUNCE_MS,
} from '../constants';
import type { Logger } from '../logger';
import { chapterText } from '../parsers/chapters';
import { fileTypeOf, loadDocument, SUPPORTED_EXTENSIONS } from '../parsers';
import type { StorageManager } from '../storage/storage';
import type { StoredFile } from '../storage/records';
import type { ParsedDocument, ReaderFile } from '../types';
import { clamp, errorMessage } from '../util';
import { ChapterPreviewPanel, type PreviewContent } from '../views/previewPanel';
import type { SidebarActions, SidebarViewModel } from '../views/sidebarProvider';
import {
	createFileId, createLocalFile, createPasteFile, fileFromRecord, mergeReloadedFile, withParsedDocument,
} from './fileFactory';
import * as session from './session';
import { DEFAULT_TOOLTIP, formatStatus, READY_TEXT, statusColor } from './statusText';

/**
 * 阅读器控制器：持有会话状态，协调状态栏、存储、预览面板和侧边栏。
 */
export class ReaderController implements SidebarActions, vscode.Disposable {
	private state: session.SessionState = session.EMPTY_SESSION;
	private opacity: number;
	private saveTimer: NodeJS.Timeout | undefined;
	private hasContentContext: boolean | null = null;
	private statusBarVisible = true;
	/** 每次切换文件递增，用于丢弃过期的异步加载结果 */
	private openToken = 0;
	private readonly chapterIds = new WeakMap<object, number>();
	private nextChapterId = 1;

	private readonly statusBar: vscode.StatusBarItem;
	private readonly preview: ChapterPreviewPanel;
	private readonly structureChanged = new vscode.EventEmitter<void>();
	private readonly disposables: vscode.Disposable[] = [];

	/** 侧边栏需要重绘时触发（文件列表、当前文件、当前章节、透明度变化） */
	readonly onDidChangeStructure = this.structureChanged.event;
	/** 数据恢复完成 */
	readonly ready: Promise<void>;

	constructor(
		extensionUri: vscode.Uri,
		private readonly storage: StorageManager,
		private readonly logger: Logger,
	) {
		this.opacity = this.readOpacity();
		this.statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
		this.statusBar.tooltip = DEFAULT_TOOLTIP;
		this.statusBar.command = 'thief-reader.toggleChapterPreview';
		this.statusBar.text = READY_TEXT;
		this.statusBar.show();

		this.preview = new ChapterPreviewPanel(extensionUri, {
			getContent: () => this.previewContent(),
			onOpened: () => this.renderStatusBar(),
			onClosed: (content, offset) => this.handlePreviewClosed(content, offset),
		}, logger);

		this.disposables.push(
			this.statusBar,
			this.preview,
			this.structureChanged,
			vscode.workspace.onDidChangeConfiguration(e => {
				if (e.affectsConfiguration(`${EXTENSION_ID}.${CONFIG_KEYS.statusBarOpacity}`)) {
					this.opacity = this.readOpacity();
					this.renderStatusBar();
					this.structureChanged.fire();
				}
			}),
		);

		this.ready = this.restore().catch(error => {
			this.logger.error('恢复阅读数据失败', error);
			void vscode.window.showErrorMessage(`恢复阅读数据失败: ${errorMessage(error)}`);
		});
	}

	// ---------- 导航 ----------

	scrollBy(delta: number): void {
		this.apply(session.scrollBy(this.state, delta, Date.now()), false);
	}

	/** 切换到上一章（-1）或下一章（1） */
	moveChapter(direction: -1 | 1): void {
		const index = this.state.chapterIndex;
		if (index !== null) {
			this.selectChapter(index + direction);
		}
	}

	togglePreview(): void {
		this.preview.toggle();
	}

	/** 隐藏/显示整个状态栏项 */
	toggleStatusBarVisibility(): void {
		this.statusBarVisible = !this.statusBarVisible;
		if (this.statusBarVisible) {
			this.renderStatusBar();
			this.statusBar.show();
		} else {
			this.statusBar.hide();
		}
	}

	showPreview(): void {
		this.preview.show();
	}

	hidePreview(): void {
		this.preview.hide();
	}

	// ---------- 侧边栏操作 ----------

	async pickFile(): Promise<void> {
		const uris = await vscode.window.showOpenDialog({
			canSelectMany: false,
			openLabel: '选择文件',
			filters: {
				'支持的文件': SUPPORTED_EXTENSIONS,
				'PDF文件': ['pdf'],
				'文本文件': ['txt'],
				'EPUB电子书': ['epub'],
			},
		});
		if (uris?.[0]) {
			await this.loadLocalFile(uris[0].fsPath);
		}
	}

	async selectFile(fileId: string): Promise<void> {
		const file = session.findFile(this.state, fileId);
		if (!file) {
			return;
		}
		if (file.status !== 'active') {
			const reason = file.status === 'missing' ? '已不存在' : '解析失败';
			void vscode.window.showWarningMessage(`文件 "${file.name}" ${reason}，无法打开`);
			return;
		}
		this.preview.hide();
		await this.openFile(fileId, false);
	}

	selectChapter(index: number): void {
		// 先关预览，让预览中的滚动位置写回旧章节，而不是新章节
		this.preview.hide();
		this.apply(session.selectChapter(this.state, index, Date.now()));
	}

	removeFile(fileId: string): void {
		const file = session.findFile(this.state, fileId);
		if (!file) {
			return;
		}
		if (fileId === this.state.currentFileId) {
			this.preview.hide();
		}
		this.apply(session.removeFile(this.state, fileId));
		if (file.type === '粘贴') {
			void this.storage.deletePaste(fileId);
		}
		void vscode.window.showInformationMessage(`已删除${file.type}文件: ${file.name}`);
	}

	loadPaste(content: string): void {
		const text = content.trim();
		if (text.length === 0 || text.length > MAX_PASTE_LENGTH) {
			return;
		}
		this.preview.hide();
		const now = Date.now();
		const file = createPasteFile(createFileId(now), text, now);
		const added = session.upsertFile(this.state, file);
		this.apply(session.selectFile(added, file.id, now).state);
		void vscode.window.showInformationMessage(`成功加载粘贴内容，共${file.chapters?.length ?? 0}个章节`);
	}

	setOpacity(value: number): void {
		this.opacity = clamp(Math.round(value), OPACITY_RANGE.min, OPACITY_RANGE.max);
		this.renderStatusBar();
		vscode.workspace.getConfiguration(EXTENSION_ID)
			.update(CONFIG_KEYS.statusBarOpacity, this.opacity, vscode.ConfigurationTarget.Global)
			.then(undefined, error => this.logger.error('保存透明度失败', error));
	}

	cleanupMissingFiles(): void {
		const invalid = this.state.files.filter(f => f.status !== 'active');
		if (invalid.some(f => f.id === this.state.currentFileId)) {
			this.preview.hide();
		}
		this.apply(session.removeInvalidFiles(this.state));
		invalid.filter(f => f.type === '粘贴').forEach(f => void this.storage.deletePaste(f.id));
		void vscode.window.showInformationMessage(`已清理 ${invalid.length} 个失效文件`);
	}

	viewModel(): SidebarViewModel {
		const file = session.currentFile(this.state);
		const chapters = file?.chapters ?? [];
		return {
			files: this.state.files.map(({ id, name, type, status }) => ({ id, name, type, status })),
			currentFileId: this.state.currentFileId,
			chaptersKey: `${file?.id ?? ''}:${this.chapterListId(chapters)}`,
			chapterTitles: chapters.map(c => c.title),
			activeChapter: this.state.chapterIndex,
			opacity: this.opacity,
		};
	}

	/** 立即写盘（扩展停用时调用） */
	async flush(): Promise<void> {
		if (this.saveTimer) {
			clearTimeout(this.saveTimer);
			this.saveTimer = undefined;
		}
		await this.save();
	}

	dispose(): void {
		this.disposables.forEach(d => d.dispose());
	}

	// ---------- 内部实现 ----------

	private async restore(): Promise<void> {
		const records = this.storage.loadFiles();
		if (records.length === 0) {
			return;
		}
		this.statusBar.text = '正在恢复数据...';
		const files = await Promise.all(records.map(r => this.restoreFile(r)));
		this.state = { ...session.EMPTY_SESSION, files };

		const currentId = this.storage.loadCurrentFileId();
		if (currentId && session.findFile(this.state, currentId)?.status === 'active') {
			await this.openFile(currentId, true);
		} else {
			this.apply(this.state);
		}

		const failed = files.filter(f => f.status !== 'active');
		if (failed.length > 0) {
			this.notifyRestoreFailures(files.length, failed);
		}
	}

	private async restoreFile(record: StoredFile): Promise<ReaderFile> {
		if (record.type === '粘贴') {
			const text = await this.storage.loadPasteText(record);
			return fileFromRecord(record, text === null ? 'error' : 'active', text);
		}
		const exists = record.path !== '' && await fs.access(record.path).then(() => true, () => false);
		return fileFromRecord(record, exists ? 'active' : 'missing', null);
	}

	private notifyRestoreFailures(total: number, failed: readonly ReaderFile[]): void {
		const message = `恢复了 ${total} 个文件，其中 ${failed.length} 个加载失败`;
		void vscode.window.showWarningMessage(message, '查看详情', '清理失效文件').then(choice => {
			if (choice === '查看详情') {
				const details = failed.map(f => `• ${f.name}: ${f.status === 'missing' ? '文件不存在' : '读取失败'}`).join('\n');
				void vscode.window.showInformationMessage(details);
			} else if (choice === '清理失效文件') {
				this.cleanupMissingFiles();
			}
		});
	}

	/** 确保文件已解析，再切换过去并恢复阅读位置 */
	private async openFile(fileId: string, quiet: boolean): Promise<void> {
		const token = ++this.openToken;
		const loaded = await this.ensureParsed(fileId);
		if (!loaded || loaded.status !== 'active' || token !== this.openToken) {
			return;
		}
		const result = session.selectFile(this.state, fileId, Date.now());
		this.apply(result.state);
		if (result.positionReset && !quiet) {
			void vscode.window.showWarningMessage(`文件 "${loaded.name}" 的阅读位置已失效，已重置到开头`);
		}
	}

	private async ensureParsed(fileId: string): Promise<ReaderFile | null> {
		const file = session.findFile(this.state, fileId);
		if (!file || file.chapters !== null) {
			return file;
		}
		this.statusBar.text = `正在解析 ${file.name}...`;
		try {
			const parsed = await loadDocument(file.path, msg => this.logger.warn(msg));
			const updated = withParsedDocument(file, parsed);
			this.state = session.upsertFile(this.state, updated);
			return updated;
		} catch (error) {
			this.logger.error(`解析文件失败: ${file.path}`, error);
			void vscode.window.showErrorMessage(`文件 "${file.name}" 解析失败: ${errorMessage(error)}`);
			this.apply(session.upsertFile(this.state, { ...file, status: 'error', chapters: [] }));
			return null;
		}
	}

	private async loadLocalFile(filePath: string): Promise<void> {
		const name = path.basename(filePath);
		if (!fileTypeOf(filePath)) {
			void vscode.window.showErrorMessage(`不支持的文件格式: ${path.extname(filePath) || name}`);
			return;
		}
		const existing = this.state.files.find(f => f.path === filePath);
		if (existing) {
			const choice = await vscode.window.showInformationMessage(`文件 "${name}" 已存在，是否重新加载？`, '重新加载', '取消');
			if (choice !== '重新加载') {
				return;
			}
		}

		this.statusBar.text = `正在解析 ${name}...`;
		try {
			const parsed = await loadDocument(filePath, msg => this.logger.warn(msg));
			const now = Date.now();
			if (existing) {
				this.applyReloadedFile(existing, parsed);
			} else {
				this.apply(session.upsertFile(this.state, createLocalFile(createFileId(now), name, filePath, parsed, now)));
				void vscode.window.showInformationMessage(`成功加载${parsed.type}文件: ${name}`);
			}
		} catch (error) {
			this.logger.error(`加载文件失败: ${filePath}`, error);
			this.renderStatusBar();
			void vscode.window.showErrorMessage(`加载文件失败: ${errorMessage(error)}`);
		}
	}

	private applyReloadedFile(existing: ReaderFile, parsed: ParsedDocument): void {
		const { file, positionReset } = mergeReloadedFile(existing, parsed);
		let next = session.upsertFile(this.state, file);
		if (file.id === this.state.currentFileId) {
			this.preview.hide();
			next = session.selectFile(next, file.id, Date.now()).state;
		}
		this.apply(next);
		if (positionReset) {
			void vscode.window.showInformationMessage('文件内容已变化，阅读位置已重置到开头');
		}
		void vscode.window.showInformationMessage(`成功重新加载${file.type}文件: ${file.name}`);
	}

	/** 更新状态并刷新所有视图；structural=false 时只刷新状态栏（滚动场景） */
	private apply(next: session.SessionState, structural = true): void {
		const changed = next !== this.state;
		this.state = next;
		this.renderStatusBar();
		this.updateContextKey();
		if (changed) {
			this.scheduleSave();
		}
		if (structural) {
			this.structureChanged.fire();
		}
	}

	private renderStatusBar(): void {
		const chapter = session.currentChapter(this.state);
		const status = chapter
			? formatStatus(chapter.title, chapterText(chapter), this.state.offset)
			: { text: READY_TEXT, tooltip: DEFAULT_TOOLTIP };
		this.statusBar.color = statusColor(this.opacity);
		this.statusBar.text = status.text;
		this.statusBar.tooltip = status.tooltip;
	}

	private updateContextKey(): void {
		const hasContent = session.hasReadableChapter(this.state);
		if (hasContent !== this.hasContentContext) {
			this.hasContentContext = hasContent;
			void vscode.commands.executeCommand('setContext', CONTEXT_HAS_CONTENT, hasContent);
		}
	}

	private previewContent(): PreviewContent | null {
		const chapter = session.currentChapter(this.state);
		const { currentFileId, chapterIndex, offset } = this.state;
		if (!chapter || currentFileId === null || chapterIndex === null) {
			return null;
		}
		return { fileId: currentFileId, chapterIndex, title: chapter.title, text: chapterText(chapter), offset };
	}

	private handlePreviewClosed(content: PreviewContent, offset: number): void {
		const isSameChapter = content.fileId === this.state.currentFileId && content.chapterIndex === this.state.chapterIndex;
		// 已切换到别的章节时丢弃，避免把旧章节的位置写到新章节上
		this.apply(isSameChapter ? session.setOffset(this.state, offset, Date.now()) : this.state, false);
	}

	private scheduleSave(): void {
		if (this.saveTimer) {
			clearTimeout(this.saveTimer);
		}
		this.saveTimer = setTimeout(() => {
			this.saveTimer = undefined;
			void this.save();
		}, SAVE_DEBOUNCE_MS);
	}

	private async save(): Promise<void> {
		try {
			await this.storage.save(this.state.files, this.state.currentFileId);
		} catch (error) {
			this.logger.error('保存阅读状态失败', error);
		}
	}

	private readOpacity(): number {
		const value = vscode.workspace.getConfiguration(EXTENSION_ID).get<number>(CONFIG_KEYS.statusBarOpacity, OPACITY_RANGE.max);
		return clamp(value, OPACITY_RANGE.min, OPACITY_RANGE.max);
	}

	private chapterListId(chapters: object): number {
		let id = this.chapterIds.get(chapters);
		if (id === undefined) {
			id = this.nextChapterId++;
			this.chapterIds.set(chapters, id);
		}
		return id;
	}
}
