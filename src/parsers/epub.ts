import { EPub } from 'epub2';
import type { Chapter, ParsedDocument } from '../types';
import { stripHtml } from './html';
import { isContentLine } from './chapters';
import { errorMessage } from '../util';

export type WarnFn = (message: string) => void;

/**
 * 解析 EPUB：按 spine 顺序读取章节，标题优先取 spine 自带标题，其次取目录（toc）标题。
 */
export async function parseEpub(filePath: string, warn: WarnFn = () => undefined): Promise<ParsedDocument> {
	const epub = await EPub.createAsync(filePath);
	const tocTitles = new Map<string, string>();
	for (const item of epub.toc ?? []) {
		if (item.id && item.title) {
			tocTitles.set(item.id, item.title);
		}
	}

	const chapters: Chapter[] = [];
	const texts: string[] = [];

	for (const [index, item] of (epub.flow ?? []).entries()) {
		if (!item.id) {
			continue;
		}
		try {
			const html = await epub.getChapterAsync(item.id);
			const text = stripHtml(html);
			const lines = text.split('\n').map(l => l.trim()).filter(isContentLine);
			if (lines.length === 0) {
				continue;
			}
			chapters.push({
				title: item.title || tocTitles.get(item.id) || `章节 ${index + 1}`,
				startLine: 0,
				content: lines,
			});
			texts.push(text);
		} catch (error) {
			warn(`跳过 EPUB 章节 ${item.id}: ${errorMessage(error)}`);
		}
	}

	const fullText = texts.join('\n');
	const finalChapters = chapters.length > 0
		? chapters
		: [{ title: '全文内容', startLine: 0, content: fullText.split('\n').filter(isContentLine) }];

	return { type: 'EPUB', fullText, chapters: finalChapters, pages: finalChapters.length };
}
