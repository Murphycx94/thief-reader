/** 文件类型。'粘贴' 沿用旧版本的存储值，保证已保存数据兼容。 */
export type FileType = 'PDF' | 'TXT' | 'EPUB' | '粘贴';

/** active: 可读；missing: 文件不存在；error: 解析失败 */
export type FileStatus = 'active' | 'missing' | 'error';

export interface Chapter {
	readonly title: string;
	/** 章节标题在原文中的行号，用于旧数据迁移；无意义时为 0 */
	readonly startLine: number;
	readonly content: readonly string[];
}

export interface ParsedDocument {
	readonly type: FileType;
	readonly fullText: string;
	readonly chapters: readonly Chapter[];
	readonly pages: number;
}

/** 章节索引 -> 字符偏移 */
export type ChapterPositions = Readonly<Record<number, number>>;

export interface ReaderFile {
	readonly id: string;
	readonly name: string;
	readonly type: FileType;
	readonly path: string;
	readonly status: FileStatus;
	/** null 表示尚未解析（懒加载） */
	readonly chapters: readonly Chapter[] | null;
	/** 只有粘贴内容会持久化全文 */
	readonly fullText: string;
	readonly pages: number;
	readonly addedTime: number;
	readonly lastChapter: number | null;
	readonly lastScrollOffset: number;
	readonly lastReadTime: number | null;
	readonly chapterPositions: ChapterPositions;
	/** 章节切分算法版本，用于旧阅读进度迁移 */
	readonly chapterSchema: number;
}
