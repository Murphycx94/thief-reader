import { randomBytes } from 'crypto';

export interface WebviewHtmlOptions {
	readonly title: string;
	readonly cspSource: string;
	readonly styleUri: string;
	readonly scriptUri: string;
	readonly body: string;
	readonly nonce?: string;
}

export function createNonce(): string {
	return randomBytes(16).toString('base64').replace(/[^a-zA-Z0-9]/g, '');
}

export function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

/**
 * 生成带 CSP 的 webview 页面：脚本只允许带 nonce 的本地文件，禁止内联脚本和事件属性。
 * body 必须是静态 HTML，动态内容一律在前端用 textContent 渲染。
 */
export function buildWebviewHtml(options: WebviewHtmlOptions): string {
	const nonce = options.nonce ?? createNonce();
	const csp = [
		"default-src 'none'",
		`style-src ${options.cspSource}`,
		`script-src 'nonce-${nonce}'`,
		`img-src ${options.cspSource}`,
		`font-src ${options.cspSource}`,
	].join('; ');

	return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
	<meta charset="UTF-8">
	<meta http-equiv="Content-Security-Policy" content="${csp}">
	<meta name="viewport" content="width=device-width, initial-scale=1.0">
	<title>${escapeHtml(options.title)}</title>
	<link rel="stylesheet" href="${escapeHtml(options.styleUri)}">
</head>
<body>
${options.body}
	<script nonce="${nonce}" src="${escapeHtml(options.scriptUri)}"></script>
</body>
</html>`;
}
