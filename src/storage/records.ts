import type { ChapterPositions, FileStatus, FileType, ReaderFile } from '../types';

/** globalState 中持久化的文件记录。字段名与 v0.0.10 保持一致。 */
export interface StoredFile {
	readonly id: string;
	readonly name: string;
	readonly type: FileType;
	readonly path: string;
	/** 旧版本把粘贴全文内联在这里；新版本存到 globalStorage 文件中，仅在写文件失败时内联 */
	readonly fullText?: string;
	readonly addedTime: number;
	readonly status: FileStatus;
	readonly lastChapter: number | null;
	readonly lastScrollOffset: number;
	readonly lastReadTime: number | null;
	readonly chapterPositions: ChapterPositions;
	/** 缺省视为 1（旧版本切分算法） */
	readonly chapterSchema?: number;
}

const FILE_TYPES: readonly FileType[] = ['PDF', 'TXT', 'EPUB', '粘贴'];
const FILE_STATUSES: readonly FileStatus[] = ['active', 'missing', 'error'];
const LEGACY_SCHEMA = 1;

export function serializeFile(file: ReaderFile, inlineText: boolean): StoredFile {
	return {
		id: file.id,
		name: file.name,
		type: file.type,
		path: file.path,
		...(inlineText ? { fullText: file.fullText } : {}),
		addedTime: file.addedTime,
		status: file.status,
		lastChapter: file.lastChapter,
		lastScrollOffset: file.lastScrollOffset,
		lastReadTime: file.lastReadTime,
		chapterPositions: file.chapterPositions,
		chapterSchema: file.chapterSchema,
	};
}

/**
 * 校验并规范化 globalState 中读出的数据，丢弃无法识别的记录。
 */
export function parseStoredFiles(raw: unknown): StoredFile[] {
	if (!Array.isArray(raw)) {
		return [];
	}
	return raw.flatMap((item: unknown): StoredFile[] => {
		const record = parseStoredFile(item);
		return record ? [record] : [];
	});
}

function parseStoredFile(item: unknown): StoredFile | null {
	if (!isObject(item) || typeof item.id !== 'string' || typeof item.name !== 'string') {
		return null;
	}
	const type = FILE_TYPES.find(t => t === item.type);
	if (!type) {
		return null;
	}
	return {
		id: item.id,
		name: item.name,
		type,
		path: typeof item.path === 'string' ? item.path : '',
		...(typeof item.fullText === 'string' && item.fullText ? { fullText: item.fullText } : {}),
		addedTime: numberOr(item.addedTime, Date.now()),
		status: FILE_STATUSES.find(s => s === item.status) ?? 'active',
		lastChapter: nonNegativeIntOrNull(item.lastChapter),
		lastScrollOffset: Math.max(0, numberOr(item.lastScrollOffset, 0)),
		lastReadTime: typeof item.lastReadTime === 'number' ? item.lastReadTime : null,
		chapterPositions: parsePositions(item.chapterPositions),
		chapterSchema: numberOr(item.chapterSchema, LEGACY_SCHEMA),
	};
}

function parsePositions(raw: unknown): ChapterPositions {
	if (!isObject(raw)) {
		return {};
	}
	const result: Record<number, number> = {};
	for (const [key, value] of Object.entries(raw)) {
		const index = Number(key);
		if (Number.isInteger(index) && index >= 0 && typeof value === 'number' && value >= 0) {
			result[index] = value;
		}
	}
	return result;
}

export function parseCurrentFileId(raw: unknown): string | null {
	return isObject(raw) && typeof raw.currentFileId === 'string' ? raw.currentFileId : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function numberOr(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function nonNegativeIntOrNull(value: unknown): number | null {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}
