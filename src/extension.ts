import * as vscode from 'vscode';
import { COMMANDS, PAGE_STEP, VIEW_CONTAINER_COMMAND, VIEW_ID } from './constants';
import { Logger } from './logger';
import { ReaderController } from './reader/readerController';
import { StorageManager } from './storage/storage';
import { SidebarProvider } from './views/sidebarProvider';

let controller: ReaderController | undefined;

export function activate(context: vscode.ExtensionContext): void {
	const logger = new Logger();
	const storage = new StorageManager(
		context.globalState,
		context.globalStorageUri.fsPath,
		(message, error) => logger.error(message, error),
	);
	const reader = new ReaderController(context.extensionUri, storage, logger);
	controller = reader;

	const sidebar = new SidebarProvider(context.extensionUri, reader, () => reader.viewModel(), logger);

	/** 导航命令要等数据恢复完成，否则刚启动时按快捷键会落空 */
	const whenReady = (action: () => void) => async (): Promise<void> => {
		await reader.ready;
		action();
	};

	context.subscriptions.push(
		logger,
		reader,
		reader.onDidChangeStructure(() => sidebar.render()),
		vscode.window.registerWebviewViewProvider(VIEW_ID, sidebar),
		vscode.commands.registerCommand(COMMANDS.open, () => vscode.commands.executeCommand(VIEW_CONTAINER_COMMAND)),
		vscode.commands.registerCommand(COMMANDS.previousPage, whenReady(() => reader.scrollBy(-PAGE_STEP))),
		vscode.commands.registerCommand(COMMANDS.nextPage, whenReady(() => reader.scrollBy(PAGE_STEP))),
		vscode.commands.registerCommand(COMMANDS.previousChapter, whenReady(() => reader.moveChapter(-1))),
		vscode.commands.registerCommand(COMMANDS.nextChapter, whenReady(() => reader.moveChapter(1))),
		vscode.commands.registerCommand(COMMANDS.toggleChapterPreview, whenReady(() => reader.togglePreview())),
		vscode.commands.registerCommand(COMMANDS.toggleVisibility, () => reader.toggleStatusBarVisibility()),
		vscode.commands.registerCommand(COMMANDS.showHoverPreview, whenReady(() => reader.showPreview())),
		vscode.commands.registerCommand(COMMANDS.hideHoverPreview, () => reader.hidePreview()),
	);

	logger.info('thief-reader 已激活');
}

export async function deactivate(): Promise<void> {
	await controller?.flush();
	controller = undefined;
}
