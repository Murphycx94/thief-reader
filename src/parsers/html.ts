/** 整块移除（连同内容）的标签：脚本、样式和各种媒体 */
const BLOCK_TAGS_TO_DROP = [
	'script', 'style', 'svg', 'figure', 'picture', 'canvas',
	'video', 'audio', 'object', 'iframe', 'head',
];

const VOID_TAGS_TO_DROP = /<(img|embed|source|track)\b[^>]*>/gi;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
	nbsp: ' ',
	lt: '<',
	gt: '>',
	amp: '&',
	quot: '"',
	apos: "'",
	hellip: '…',
	mdash: '—',
	ndash: '–',
	lsquo: '‘',
	rsquo: '’',
	ldquo: '“',
	rdquo: '”',
	middot: '·',
};

/**
 * 单次扫描解码 HTML 实体，避免 "&amp;lt;" 被二次解码成 "<"。
 */
export function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, body: string) => {
		if (body[0] === '#') {
			const isHex = body[1] === 'x' || body[1] === 'X';
			const codePoint = parseInt(body.slice(isHex ? 2 : 1), isHex ? 16 : 10);
			return isValidCodePoint(codePoint) ? String.fromCodePoint(codePoint) : match;
		}
		return NAMED_ENTITIES[body.toLowerCase()] ?? match;
	});
}

function isValidCodePoint(value: number): boolean {
	return Number.isInteger(value) && value > 0 && value <= 0x10ffff;
}

/**
 * 把 EPUB 章节 HTML 转成纯文本，只保留文字。
 */
export function stripHtml(html: string): string {
	let text = html;

	for (const tag of BLOCK_TAGS_TO_DROP) {
		text = text.replace(new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, 'gi'), '');
	}
	text = text.replace(VOID_TAGS_TO_DROP, '');
	text = text.replace(/<!--[\s\S]*?-->/g, '');

	text = text.replace(/data:image\/[a-z+]+;base64,[a-z0-9+/=]+/gi, '');
	text = text.replace(/https?:\/\/[^\s<>"]+\.(jpe?g|png|gif|bmp|webp|svg|ico)\b/gi, '');

	text = text.replace(/<br\s*\/?>/gi, '\n');
	text = text.replace(/<\/(p|h[1-6])>/gi, '\n\n');
	text = text.replace(/<\/(div|li|tr|blockquote)>/gi, '\n');
	text = text.replace(/<[^>]+>/g, '');

	text = decodeEntities(text);

	text = text.replace(/[ \t ]+/g, ' ');
	text = text.replace(/ *\n */g, '\n');
	text = text.replace(/\n{3,}/g, '\n\n');
	return text.trim();
}
