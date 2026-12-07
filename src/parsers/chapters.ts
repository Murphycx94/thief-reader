import type { Chapter } from '../types';

/** 标题行最大长度，超过视为正文 */
const MAX_HEADING_LENGTH = 40;
/** 弱规则（编号、书名号等）标题的最大长度，减少把正文误判为标题 */
const MAX_WEAK_HEADING_LENGTH = 20;
/** 文件没有识别出章节时，按这个字数切成若干部分 */
const DEFAULT_CHUNK_SIZE = 3000;
const PREAMBLE_TITLE = '开篇';
const FALLBACK_TITLE_LENGTH = 10;

const CN_NUM = '零〇一二三四五六七八九十百千万两0-9０-９';

/** 强规则：基本不会和正文混淆 */
const STRONG_HEADINGS: readonly RegExp[] = [
	new RegExp(`^第[${CN_NUM}]+[章回节卷集部篇幕]`),
	/^(chapter|part|book|volume|section)\s+(\d+|[ivxlcdm]+)\b/i,
	/^(序[章言幕曲]?|前言|引言|引子|楔子|尾声|后记|结语|附录|致谢|番外|终章|目录|简介|内容简介)(?=$|[\s：:\-—·])/,
];

/** 装饰标题，如 ===标题===，标题取中间部分 */
const DECORATED_HEADING = /^(={3,}|-{3,}|\*{3,})\s*(\S.*?)\s*(={3,}|-{3,}|\*{3,})$/;

/** 弱规则：必须足够短，且不能以句子标点结尾 */
const WEAK_HEADINGS: readonly RegExp[] = [
	/^[一二三四五六七八九十百]+、\S/,
	/^\d{1,4}[、．]\S/,
	/^【[^】]+】$/,
	/^《[^》]+》$/,
];

/** 强规则标题也不应以逗号、句号这类句中/句末标点结尾 */
const STRONG_DISALLOWED_ENDING = /[。，；、,;]$/;
const WEAK_DISALLOWED_ENDING = /[。，；、,;！？!?…：:”"）)]$/;

/** PDF 常见页码行，如 "12"、"- 12 -" */
const PAGE_NUMBER_LINE = /^[-—\s]*\d{1,4}[-—\s]*$/;

/**
 * 判断一行是否为章节标题；是则返回标题文本，否则返回 null。
 */
export function matchHeading(line: string): string | null {
	if (line.length === 0 || line.length > MAX_HEADING_LENGTH) {
		return null;
	}

	const decorated = DECORATED_HEADING.exec(line);
	if (decorated) {
		return decorated[2];
	}

	if (STRONG_HEADINGS.some(re => re.test(line))) {
		return STRONG_DISALLOWED_ENDING.test(line) ? null : normalizeTitle(line);
	}

	if (line.length > MAX_WEAK_HEADING_LENGTH || WEAK_DISALLOWED_ENDING.test(line)) {
		return null;
	}
	if (WEAK_HEADINGS.some(re => re.test(line)) || isAllCapsTitle(line)) {
		return normalizeTitle(line);
	}
	return null;
}

function isAllCapsTitle(line: string): boolean {
	return line.length >= 3 && /^[A-Z0-9\s\-_':]+$/.test(line) && /[A-Z]{2,}/.test(line);
}

function normalizeTitle(line: string): string {
	return line.replace(/\s+/g, ' ').trim();
}

/** 去掉空行和页码行，保留其余所有正文行（包括很短的对话行） */
export function isContentLine(line: string): boolean {
	return line.length > 0 && !PAGE_NUMBER_LINE.test(line);
}

/**
 * 按标题识别章节。没有识别到任何有内容的章节时返回空数组。
 *
 * - 第一个标题之前的内容会保留为「开篇」章节
 * - 没有正文的章节（通常是目录项）会被丢弃
 */
export function extractChapters(text: string): Chapter[] {
	const lines = text.split(/\r?\n/);
	const preamble: string[] = [];
	const chapters: { title: string; startLine: number; content: string[] }[] = [];

	lines.forEach((rawLine, index) => {
		const line = rawLine.trim();
		const title = matchHeading(line);
		if (title !== null) {
			chapters.push({ title, startLine: index, content: [] });
			return;
		}
		if (!isContentLine(line)) {
			return;
		}
		const target = chapters.length > 0 ? chapters[chapters.length - 1].content : preamble;
		target.push(line);
	});

	const withContent = chapters.filter(c => c.content.length > 0);
	if (withContent.length === 0) {
		return [];
	}
	return preamble.length > 0
		? [{ title: PREAMBLE_TITLE, startLine: 0, content: preamble }, ...withContent]
		: withContent;
}

/**
 * 文件兜底：按固定字数在行边界上切分。
 */
export function createChunkChapters(text: string, chunkSize = DEFAULT_CHUNK_SIZE): Chapter[] {
	const lines = text.split(/\r?\n/).map(l => l.trim()).filter(isContentLine);
	const chapters: Chapter[] = [];
	let current: string[] = [];
	let currentLength = 0;

	const flush = (): void => {
		if (current.length > 0) {
			chapters.push({ title: `第 ${chapters.length + 1} 部分`, startLine: 0, content: current });
			current = [];
			currentLength = 0;
		}
	};

	for (const line of lines) {
		current.push(line);
		currentLength += line.length;
		if (currentLength >= chunkSize) {
			flush();
		}
	}
	flush();

	return chapters.length > 0 ? chapters : [emptyChapter()];
}

/**
 * 粘贴兜底：按空行分段，每段一个章节，标题取前 10 个字。
 */
export function createParagraphChapters(text: string): Chapter[] {
	const chapters = text
		.split(/\r?\n\s*\r?\n/)
		.map(p => p.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0))
		.filter(lines => lines.length > 0)
		.map(lines => ({ title: previewTitle(lines[0]), startLine: 0, content: lines }));

	return chapters.length > 0 ? chapters : [emptyChapter()];
}

function previewTitle(line: string): string {
	const chars = Array.from(line);
	const head = chars.slice(0, FALLBACK_TITLE_LENGTH).join('');
	return chars.length > FALLBACK_TITLE_LENGTH ? `${head}...` : head || '（无标题）';
}

function emptyChapter(): Chapter {
	return { title: '（空内容）', startLine: 0, content: [] };
}

/** 本地文件：按标题分章，识别不到时按字数切分 */
export function splitFileText(text: string): Chapter[] {
	const chapters = extractChapters(text);
	return chapters.length > 0 ? chapters : createChunkChapters(text);
}

/** 粘贴内容：按标题分章，识别不到时按段落切分 */
export function splitPastedText(text: string): Chapter[] {
	const chapters = extractChapters(text);
	return chapters.length > 0 ? chapters : createParagraphChapters(text);
}

/** 章节全文。状态栏、预览弹窗和偏移量计算都以它为准。 */
export function chapterText(chapter: Chapter | null | undefined): string {
	return chapter ? chapter.content.join('\n') : '';
}
