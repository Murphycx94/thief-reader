import { STATUS_BAR_DISPLAY_LENGTH } from '../constants';

export const READY_TEXT = '准备就绪';
export const DEFAULT_TOOLTIP = '点击显示/隐藏章节预览 • 使用 Alt + 方向键滚动文字';

export interface StatusContent {
	readonly text: string;
	readonly tooltip: string;
}

/**
 * 状态栏只显示正文片段；章节标题和进度 [起-止/总] 放在悬停提示里，更隐蔽。
 */
export function formatStatus(title: string, text: string, offset: number): StatusContent {
	const total = text.length;
	const end = Math.min(offset + STATUS_BAR_DISPLAY_LENGTH, total);
	const snippet = text.slice(offset, end).replace(/\s*\n\s*/g, ' ');
	const indicator = total > STATUS_BAR_DISPLAY_LENGTH ? ` [${offset}-${end}/${total}]` : '';
	return { text: snippet, tooltip: `${title}${indicator}\n${DEFAULT_TOOLTIP}` };
}

/** 状态栏文字颜色，透明度 5-100 */
export function statusColor(opacity: number): string {
	return `rgba(135, 135, 135, ${(opacity / 100).toFixed(2)})`;
}
