const PREVIEW_LENGTH = 10;

export function formatTimestamp(timestamp: number): string {
	const d = new Date(timestamp);
	const pad = (n: number): string => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** 为粘贴内容生成名字：[粘贴内容]前10个字...（时间） */
export function generatePasteName(content: string, now: number): string {
	const chars = Array.from(content.trim().replace(/\s+/g, ' '));
	const preview = chars.slice(0, PREVIEW_LENGTH).join('');
	const time = formatTimestamp(now);
	if (chars.length === 0) {
		return `[粘贴内容]（空）（${time}）`;
	}
	const ellipsis = chars.length > PREVIEW_LENGTH ? '...' : '';
	return `[粘贴内容]${preview}${ellipsis}（${time}）`;
}
