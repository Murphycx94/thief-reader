import { CHAPTER_SCHEMA } from '../constants';
import { chapterText } from '../parsers/chapters';
import type { Chapter, ChapterPositions, FileType } from '../types';
import { legacyExtractChapters, legacyParagraphChapters, type LegacyChapter } from './legacyChapters';

export interface ReadingPosition {
	readonly lastChapter: number | null;
	readonly lastScrollOffset: number;
	readonly chapterPositions: ChapterPositions;
}

interface MigrationInput extends ReadingPosition {
	readonly type: FileType;
	readonly chapterSchema: number;
}

export function needsMigration(input: { type: FileType; chapterSchema: number }): boolean {
	return input.type !== 'EPUB' && input.chapterSchema < CHAPTER_SCHEMA;
}

/**
 * 把旧章节切分下的阅读进度换算到新的章节切分上。
 *
 * 旧章节通过标题所在行号定位到新章节中包含该行的章节；
 * 章节内偏移先定位旧章节首行在新章节中的位置，再按比例加上旧偏移。
 */
export function migratePosition(input: MigrationInput, text: string, chapters: readonly Chapter[]): ReadingPosition {
	if (!needsMigration(input)) {
		return input;
	}
	const legacy = legacyChaptersFor(input.type, text);
	const mapOne = (index: number, offset: number): [number, number] | null =>
		mapLegacyPosition(legacy, chapters, index, offset);

	let lastChapter: number | null = null;
	let lastScrollOffset = 0;
	if (input.lastChapter !== null) {
		const mapped = mapOne(input.lastChapter, input.lastScrollOffset);
		if (mapped) {
			[lastChapter, lastScrollOffset] = mapped;
		}
	}

	const chapterPositions: Record<number, number> = {};
	for (const [key, offset] of Object.entries(input.chapterPositions)) {
		const mapped = mapOne(Number(key), offset);
		if (mapped) {
			chapterPositions[mapped[0]] = mapped[1];
		}
	}
	if (lastChapter !== null) {
		chapterPositions[lastChapter] = lastScrollOffset;
	}

	return { lastChapter, lastScrollOffset, chapterPositions };
}

function legacyChaptersFor(type: FileType, text: string): LegacyChapter[] {
	const chapters = legacyExtractChapters(text);
	return type === '粘贴' && chapters.length === 0 ? legacyParagraphChapters(text) : chapters;
}

function mapLegacyPosition(
	legacy: readonly LegacyChapter[],
	chapters: readonly Chapter[],
	index: number,
	offset: number,
): [number, number] | null {
	const old = legacy[index];
	if (!old || chapters.length === 0) {
		return null;
	}

	// 旧版粘贴兜底章节没有行号，新旧结构一致时按序号对应
	const isParagraphFallback = old.startLine === 0 && legacy.every(c => c.startLine === 0);
	const newIndex = isParagraphFallback
		? Math.min(index, chapters.length - 1)
		: findContainingChapter(chapters, old.startLine);

	const newText = chapterText(chapters[newIndex]);
	const oldText = old.content.join(' ');
	const ratio = oldText.length > 0 ? Math.min(offset / oldText.length, 1) : 0;
	const anchor = old.content.length > 0 ? Math.max(0, newText.indexOf(old.content[0].trim())) : 0;
	const newOffset = Math.min(anchor + Math.round(ratio * oldText.length), Math.max(0, newText.length - 1));
	return [newIndex, newOffset];
}

/** 起始行不大于 line 的最后一个章节 */
function findContainingChapter(chapters: readonly Chapter[], line: number): number {
	let found = 0;
	chapters.forEach((chapter, i) => {
		if (chapter.startLine <= line) {
			found = i;
		}
	});
	return found;
}
