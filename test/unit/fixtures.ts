import type { Chapter, ReaderFile } from '../../src/types';

export const NOW = 1_700_000_000_000;

export function chapter(title: string, content: string[], startLine = 0): Chapter {
	return { title, startLine, content };
}

export function makeFile(overrides: Partial<ReaderFile> = {}): ReaderFile {
	return {
		id: 'f1',
		name: 'book.txt',
		type: 'TXT',
		path: '/tmp/book.txt',
		status: 'active',
		chapters: [chapter('A', ['abcdef']), chapter('B', ['xyz', '12'], 5)],
		fullText: '',
		pages: 2,
		addedTime: 1,
		lastChapter: null,
		lastScrollOffset: 0,
		lastReadTime: null,
		chapterPositions: {},
		chapterSchema: 2,
		...overrides,
	};
}
