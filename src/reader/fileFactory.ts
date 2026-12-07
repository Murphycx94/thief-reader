import { CHAPTER_SCHEMA } from '../constants';
import { splitPastedText } from '../parsers/chapters';
import { generatePasteName } from '../parsers/paste';
import { migratePosition } from '../storage/migration';
import type { StoredFile } from '../storage/records';
import type { Chapter, FileStatus, ParsedDocument, ReaderFile } from '../types';

export function createFileId(now: number): string {
	return `${now}${Math.random().toString(36).slice(2, 8)}`;
}

/** 新加载的本地文件 */
export function createLocalFile(id: string, name: string, filePath: string, parsed: ParsedDocument, now: number): ReaderFile {
	return {
		id,
		name,
		type: parsed.type,
		path: filePath,
		status: 'active',
		chapters: parsed.chapters,
		fullText: '',
		pages: parsed.pages,
		addedTime: now,
		lastChapter: null,
		lastScrollOffset: 0,
		lastReadTime: null,
		chapterPositions: {},
		chapterSchema: CHAPTER_SCHEMA,
	};
}

export function createPasteFile(id: string, content: string, now: number): ReaderFile {
	const chapters = splitPastedText(content);
	return {
		id,
		name: generatePasteName(content, now),
		type: '粘贴',
		path: '',
		status: 'active',
		chapters,
		fullText: content,
		pages: chapters.length,
		addedTime: now,
		lastChapter: null,
		lastScrollOffset: 0,
		lastReadTime: null,
		chapterPositions: {},
		chapterSchema: CHAPTER_SCHEMA,
	};
}

/** 从持久化记录恢复；本地文件的章节为 null，等真正打开时再解析 */
export function fileFromRecord(record: StoredFile, status: FileStatus, pasteText: string | null): ReaderFile {
	const base: ReaderFile = {
		id: record.id,
		name: record.name,
		type: record.type,
		path: record.path,
		status,
		chapters: status === 'active' ? null : [],
		fullText: '',
		pages: 0,
		addedTime: record.addedTime,
		lastChapter: record.lastChapter,
		lastScrollOffset: record.lastScrollOffset,
		lastReadTime: record.lastReadTime,
		chapterPositions: record.chapterPositions,
		chapterSchema: record.chapterSchema ?? 1,
	};
	if (record.type !== '粘贴' || pasteText === null || status !== 'active') {
		return base;
	}
	const chapters = splitPastedText(pasteText);
	return applyChapters({ ...base, fullText: pasteText }, pasteText, chapters, chapters.length);
}

/** 本地文件解析完成：填充章节，并在需要时迁移旧阅读进度 */
export function withParsedDocument(file: ReaderFile, parsed: ParsedDocument): ReaderFile {
	return applyChapters(file, parsed.fullText, parsed.chapters, parsed.pages);
}

function applyChapters(file: ReaderFile, text: string, chapters: readonly Chapter[], pages: number): ReaderFile {
	const position = migratePosition(file, text, chapters);
	const lastChapter = position.lastChapter !== null && position.lastChapter < chapters.length
		? position.lastChapter
		: null;
	return {
		...file,
		status: 'active',
		chapters,
		pages,
		lastChapter,
		lastScrollOffset: lastChapter === null ? 0 : position.lastScrollOffset,
		chapterPositions: position.chapterPositions,
		chapterSchema: CHAPTER_SCHEMA,
	};
}

/** 重新加载同一路径的文件时，保留原 id 和阅读进度（必要时迁移） */
export function mergeReloadedFile(oldFile: ReaderFile, parsed: ParsedDocument): { file: ReaderFile; positionReset: boolean } {
	const file = withParsedDocument(oldFile, parsed);
	return { file, positionReset: oldFile.lastChapter !== null && file.lastChapter === null };
}
