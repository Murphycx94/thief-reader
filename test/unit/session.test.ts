import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
	EMPTY_SESSION,
	currentChapter,
	hasReadableChapter,
	removeFile,
	removeInvalidFiles,
	scrollBy,
	selectAdjacentChapter,
	selectChapter,
	selectFile,
	setOffset,
	upsertFile,
	type SessionState,
} from '../../src/reader/session';
import type { ReaderFile } from '../../src/types';
import { NOW, makeFile } from './fixtures';

function sessionWith(...files: ReaderFile[]): SessionState {
	return files.reduce(upsertFile, EMPTY_SESSION);
}

function opened(file: ReaderFile = makeFile()): SessionState {
	return selectFile(sessionWith(file), file.id, NOW).state;
}

describe('selectFile', () => {
	it('opens a new file at its first chapter and records the position', () => {
		const before = sessionWith(makeFile());
		const { state, positionReset } = selectFile(before, 'f1', NOW);

		assert.equal(positionReset, false);
		assert.equal(state.currentFileId, 'f1');
		assert.equal(state.chapterIndex, 0);
		assert.equal(state.offset, 0);
		assert.equal(state.files[0].lastChapter, 0);
		assert.equal(state.files[0].lastReadTime, NOW);
		assert.deepEqual(state.files[0].chapterPositions, { 0: 0 });
		assert.equal(before.files[0].lastChapter, null, 'input state must not be mutated');
	});

	it('restores the saved chapter and clamps the saved offset', () => {
		const state = opened(makeFile({ lastChapter: 1, lastScrollOffset: 99 }));
		assert.equal(state.chapterIndex, 1);
		assert.equal(state.offset, 5);
	});

	it('resets to the first chapter when the saved chapter no longer exists', () => {
		const { state, positionReset } = selectFile(sessionWith(makeFile({ lastChapter: 7 })), 'f1', NOW);
		assert.equal(positionReset, true);
		assert.equal(state.chapterIndex, 0);
	});

	it('ignores files that are not parsed or not readable', () => {
		const unparsed = sessionWith(makeFile({ chapters: null }));
		const missing = sessionWith(makeFile({ status: 'missing' }));
		assert.equal(selectFile(unparsed, 'f1', NOW).state, unparsed);
		assert.equal(selectFile(missing, 'f1', NOW).state, missing);
		assert.equal(selectFile(unparsed, 'nope', NOW).state, unparsed);
	});
});

describe('offset navigation', () => {
	it('scrolls within the chapter and clamps at both ends', () => {
		const state = opened();
		assert.equal(scrollBy(state, 3, NOW).offset, 3);
		assert.equal(scrollBy(state, 100, NOW).offset, 5);
		assert.equal(scrollBy(state, -100, NOW).offset, 0);
	});

	it('writes the offset back to the file record', () => {
		const next = setOffset(opened(), 4.7, NOW + 1);
		assert.equal(next.offset, 4);
		assert.equal(next.files[0].lastScrollOffset, 4);
		assert.equal(next.files[0].lastReadTime, NOW + 1);
		assert.deepEqual(next.files[0].chapterPositions, { 0: 4 });
	});

	it('returns the same state object when nothing changes', () => {
		const state = opened();
		assert.equal(setOffset(state, 0, NOW), state);
		assert.equal(setOffset(EMPTY_SESSION, 5, NOW), EMPTY_SESSION);
	});
});

describe('selectChapter', () => {
	it('restores the per-chapter position', () => {
		const state = opened(makeFile({ chapterPositions: { 1: 4 } }));
		const next = selectChapter(state, 1, NOW);
		assert.equal(next.chapterIndex, 1);
		assert.equal(next.offset, 4);
		assert.equal(currentChapter(next)?.title, 'B');
	});

	it('ignores invalid indexes', () => {
		const state = opened();
		assert.equal(selectChapter(state, 2, NOW), state);
		assert.equal(selectChapter(state, -1, NOW), state);
		assert.equal(selectChapter(state, 0.5, NOW), state);
		assert.equal(selectChapter(EMPTY_SESSION, 0, NOW), EMPTY_SESSION);
	});
});

describe('selectAdjacentChapter', () => {
	it('moves to the next and previous chapter, restoring saved positions', () => {
		const state = opened(makeFile({ chapterPositions: { 1: 4 } }));
		const next = selectAdjacentChapter(state, 1, NOW);
		assert.equal(next.chapterIndex, 1);
		assert.equal(next.offset, 4);
		const back = selectAdjacentChapter(next, -1, NOW);
		assert.equal(back.chapterIndex, 0);
	});

	it('stays put at the first and last chapter', () => {
		const first = opened();
		assert.equal(selectAdjacentChapter(first, -1, NOW), first);
		const last = selectChapter(first, 1, NOW);
		assert.equal(selectAdjacentChapter(last, 1, NOW), last);
	});

	it('does nothing without an open chapter', () => {
		assert.equal(selectAdjacentChapter(EMPTY_SESSION, 1, NOW), EMPTY_SESSION);
	});
});

describe('file list updates', () => {
	it('adds new files and replaces files with the same id', () => {
		const state = sessionWith(makeFile(), makeFile({ id: 'f2' }));
		const replaced = upsertFile(state, makeFile({ name: 'renamed' }));
		assert.deepEqual(replaced.files.map(f => f.name), ['renamed', 'book.txt']);
	});

	it('clears the selection when the current file is removed', () => {
		const state = upsertFile(opened(), makeFile({ id: 'f2' }));
		const afterOther = removeFile(state, 'f2');
		const afterCurrent = removeFile(state, 'f1');

		assert.equal(afterOther.currentFileId, 'f1');
		assert.equal(afterCurrent.currentFileId, null);
		assert.equal(afterCurrent.chapterIndex, null);
		assert.equal(hasReadableChapter(afterCurrent), false);
	});

	it('removes missing and broken files', () => {
		const state = sessionWith(
			makeFile(),
			makeFile({ id: 'm', status: 'missing' }),
			makeFile({ id: 'e', status: 'error' }),
		);
		assert.deepEqual(removeInvalidFiles(state).files.map(f => f.id), ['f1']);
	});
});
