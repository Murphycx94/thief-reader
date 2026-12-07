import { chapterText } from '../parsers/chapters';
import { clamp } from '../util';
import type { Chapter, ReaderFile } from '../types';

/**
 * 阅读会话的不可变状态。所有修改函数都返回新对象，并把当前位置写回当前文件记录。
 */
export interface SessionState {
	readonly files: readonly ReaderFile[];
	readonly currentFileId: string | null;
	readonly chapterIndex: number | null;
	readonly offset: number;
}

export const EMPTY_SESSION: SessionState = {
	files: [],
	currentFileId: null,
	chapterIndex: null,
	offset: 0,
};

export function findFile(state: SessionState, fileId: string | null): ReaderFile | null {
	return fileId === null ? null : state.files.find(f => f.id === fileId) ?? null;
}

export function currentFile(state: SessionState): ReaderFile | null {
	return findFile(state, state.currentFileId);
}

export function currentChapter(state: SessionState): Chapter | null {
	const file = currentFile(state);
	if (!file?.chapters || state.chapterIndex === null) {
		return null;
	}
	return file.chapters[state.chapterIndex] ?? null;
}

export function hasReadableChapter(state: SessionState): boolean {
	return currentChapter(state) !== null;
}

function maxOffsetOf(chapter: Chapter | null): number {
	return Math.max(0, chapterText(chapter).length - 1);
}

function mapFile(state: SessionState, fileId: string, update: (f: ReaderFile) => ReaderFile): SessionState {
	return { ...state, files: state.files.map(f => (f.id === fileId ? update(f) : f)) };
}

/** 把当前章节和偏移写回当前文件的阅读记录 */
function commitPosition(state: SessionState, now: number): SessionState {
	const { currentFileId, chapterIndex, offset } = state;
	if (currentFileId === null || chapterIndex === null) {
		return state;
	}
	return mapFile(state, currentFileId, f => ({
		...f,
		lastChapter: chapterIndex,
		lastScrollOffset: offset,
		lastReadTime: now,
		chapterPositions: { ...f.chapterPositions, [chapterIndex]: offset },
	}));
}

export function setOffset(state: SessionState, offset: number, now: number): SessionState {
	const chapter = currentChapter(state);
	if (!chapter) {
		return state;
	}
	const next = clamp(Math.floor(offset), 0, maxOffsetOf(chapter));
	return next === state.offset ? state : commitPosition({ ...state, offset: next }, now);
}

export function scrollBy(state: SessionState, delta: number, now: number): SessionState {
	return setOffset(state, state.offset + delta, now);
}

export function selectChapter(state: SessionState, index: number, now: number): SessionState {
	const file = currentFile(state);
	if (!file?.chapters || !Number.isInteger(index) || index < 0 || index >= file.chapters.length) {
		return state;
	}
	const saved = file.chapterPositions[index] ?? 0;
	const offset = clamp(saved, 0, maxOffsetOf(file.chapters[index]));
	return commitPosition({ ...state, chapterIndex: index, offset }, now);
}

/** 切换到上一章（-1）或下一章（1）；已在首/末章时保持不变 */
export function selectAdjacentChapter(state: SessionState, direction: -1 | 1, now: number): SessionState {
	return state.chapterIndex === null ? state : selectChapter(state, state.chapterIndex + direction, now);
}

export interface SelectFileResult {
	readonly state: SessionState;
	/** 保存的章节已超出范围，被重置到开头 */
	readonly positionReset: boolean;
}

/**
 * 切换到指定文件并恢复它的阅读位置。调用前文件章节必须已加载。
 */
export function selectFile(state: SessionState, fileId: string, now: number): SelectFileResult {
	const file = findFile(state, fileId);
	if (!file?.chapters || file.status !== 'active') {
		return { state, positionReset: false };
	}
	const count = file.chapters.length;
	const firstChapter = count > 0 ? 0 : null;
	const { lastChapter } = file;

	let chapterIndex: number | null = firstChapter;
	let offset = 0;
	let positionReset = false;

	if (lastChapter !== null && lastChapter < count) {
		chapterIndex = lastChapter;
		offset = clamp(file.lastScrollOffset, 0, maxOffsetOf(file.chapters[lastChapter]));
	} else if (lastChapter !== null) {
		positionReset = true;
	}

	const next = commitPosition({ ...state, currentFileId: fileId, chapterIndex, offset }, now);
	return { state: next, positionReset };
}

/** 新增文件；若已存在相同 id 则替换 */
export function upsertFile(state: SessionState, file: ReaderFile): SessionState {
	const exists = state.files.some(f => f.id === file.id);
	return exists
		? mapFile(state, file.id, () => file)
		: { ...state, files: [...state.files, file] };
}

function clearSelectionIfGone(state: SessionState): SessionState {
	return findFile(state, state.currentFileId)
		? state
		: { ...state, currentFileId: null, chapterIndex: null, offset: 0 };
}

export function removeFile(state: SessionState, fileId: string): SessionState {
	return clearSelectionIfGone({ ...state, files: state.files.filter(f => f.id !== fileId) });
}

export function removeInvalidFiles(state: SessionState): SessionState {
	return clearSelectionIfGone({ ...state, files: state.files.filter(f => f.status === 'active') });
}
