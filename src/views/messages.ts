import { MAX_PASTE_LENGTH } from '../constants';

/**
 * webview 发来的消息校验。不依赖 vscode，方便单元测试。
 * webview 内容不可信，所有字段都在这里收窄类型。
 */

export type SidebarMessage =
	| { command: 'ready' | 'pickFile' | 'cleanupMissingFiles' }
	| { command: 'selectFile' | 'removeFile'; fileId: string }
	| { command: 'selectChapter'; index: number }
	| { command: 'loadPaste'; content: string }
	| { command: 'setOpacity'; value: number };

export function parseSidebarMessage(raw: unknown): SidebarMessage | null {
	if (typeof raw !== 'object' || raw === null) {
		return null;
	}
	const msg = raw as Record<string, unknown>;
	switch (msg.command) {
		case 'ready':
		case 'pickFile':
		case 'cleanupMissingFiles':
			return { command: msg.command };
		case 'selectFile':
		case 'removeFile':
			return typeof msg.fileId === 'string' ? { command: msg.command, fileId: msg.fileId } : null;
		case 'selectChapter':
			return Number.isInteger(msg.index) ? { command: msg.command, index: msg.index as number } : null;
		case 'loadPaste':
			return typeof msg.content === 'string' && msg.content.length <= MAX_PASTE_LENGTH
				? { command: msg.command, content: msg.content }
				: null;
		case 'setOpacity':
			return typeof msg.value === 'number' && Number.isFinite(msg.value)
				? { command: msg.command, value: msg.value }
				: null;
		default:
			return null;
	}
}

export type PreviewMessage =
	| { type: 'ready' }
	| { type: 'hide' }
	| { type: 'scrollPositionChanged'; charOffset: number }
	| { type: 'popupOpacityChanged'; value: number };

export function parsePreviewMessage(raw: unknown): PreviewMessage | null {
	if (typeof raw !== 'object' || raw === null) {
		return null;
	}
	const msg = raw as Record<string, unknown>;
	switch (msg.type) {
		case 'ready':
		case 'hide':
			return { type: msg.type };
		case 'scrollPositionChanged':
			return typeof msg.charOffset === 'number' && Number.isFinite(msg.charOffset)
				? { type: msg.type, charOffset: msg.charOffset }
				: null;
		case 'popupOpacityChanged':
			return typeof msg.value === 'number' && Number.isFinite(msg.value)
				? { type: msg.type, value: msg.value }
				: null;
		default:
			return null;
	}
}
