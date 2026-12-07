import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { migratePosition, needsMigration } from '../../src/storage/migration';
import { parseCurrentFileId, parseStoredFiles, serializeFile } from '../../src/storage/records';
import { splitFileText, splitPastedText } from '../../src/parsers/chapters';
import { makeFile } from './fixtures';

describe('parseStoredFiles', () => {
	it('returns an empty list for non-array input', () => {
		assert.deepEqual(parseStoredFiles(null), []);
		assert.deepEqual(parseStoredFiles({}), []);
	});

	it('drops records without a valid id, name or type', () => {
		assert.deepEqual(parseStoredFiles([{ id: 1 }, { id: 'a', name: 'n', type: 'DOC' }, 'x']), []);
	});

	it('fills defaults for a minimal legacy record', () => {
		const [record] = parseStoredFiles([{ id: 'a', name: 'n', type: 'TXT' }]);
		assert.equal(record.path, '');
		assert.equal(record.status, 'active');
		assert.equal(record.lastChapter, null);
		assert.equal(record.lastScrollOffset, 0);
		assert.equal(record.lastReadTime, null);
		assert.deepEqual(record.chapterPositions, {});
		assert.equal(record.chapterSchema, 1);
		assert.equal(typeof record.addedTime, 'number');
		assert.equal('fullText' in record, false);
	});

	it('sanitizes positions, chapter indexes and statuses', () => {
		const [record] = parseStoredFiles([{
			id: 'a', name: 'n', type: '粘贴', status: 'weird', fullText: 'hi',
			lastChapter: -1, lastScrollOffset: -5,
			chapterPositions: { 0: 10, x: 5, 2: -1, 3: 'a' },
		}]);
		assert.equal(record.status, 'active');
		assert.equal(record.lastChapter, null);
		assert.equal(record.lastScrollOffset, 0);
		assert.equal(record.fullText, 'hi');
		assert.deepEqual(record.chapterPositions, { 0: 10 });
	});

	it('round-trips serialized files', () => {
		const file = makeFile({ lastChapter: 1, lastScrollOffset: 3, lastReadTime: 9, chapterPositions: { 1: 3 } });
		const [record] = parseStoredFiles([serializeFile(file, false)]);
		assert.deepEqual(record, serializeFile(file, false));
		assert.equal('fullText' in serializeFile(file, false), false);
		assert.equal(serializeFile({ ...file, fullText: 'x' }, true).fullText, 'x');
	});
});

describe('parseCurrentFileId', () => {
	it('reads the id only when it is a string', () => {
		assert.equal(parseCurrentFileId({ currentFileId: 'x' }), 'x');
		assert.equal(parseCurrentFileId({ currentFileId: 1 }), null);
		assert.equal(parseCurrentFileId(undefined), null);
	});
});

describe('needsMigration', () => {
	it('only migrates non-EPUB files from older chapter schemas', () => {
		assert.equal(needsMigration({ type: 'TXT', chapterSchema: 1 }), true);
		assert.equal(needsMigration({ type: '粘贴', chapterSchema: 1 }), true);
		assert.equal(needsMigration({ type: 'TXT', chapterSchema: 2 }), false);
		assert.equal(needsMigration({ type: 'EPUB', chapterSchema: 1 }), false);
	});
});

describe('migratePosition', () => {
	// 旧算法：丢弃开篇和 ≤5 字的行；新算法：保留开篇（新增第 0 章）和短行
	const text = [
		'这是开篇的一段文字内容',
		'第一章 起',
		'他说道：这是第一句话。',
		'好',
		'这是第二句很长的话语。',
		'第二章 承',
		'故事继续发展下去了呢',
	].join('\n');
	const chapters = splitFileText(text);

	it('maps legacy chapters to the new chapter containing their heading', () => {
		const result = migratePosition(
			{ type: 'TXT', chapterSchema: 1, lastChapter: 0, lastScrollOffset: 12, chapterPositions: { 0: 12, 1: 3 } },
			text,
			chapters,
		);
		assert.deepEqual(chapters.map(c => c.title), ['开篇', '第一章 起', '第二章 承']);
		assert.deepEqual(result, { lastChapter: 1, lastScrollOffset: 12, chapterPositions: { 1: 12, 2: 3 } });
	});

	it('drops positions whose legacy chapter no longer exists', () => {
		const result = migratePosition(
			{ type: 'TXT', chapterSchema: 1, lastChapter: 9, lastScrollOffset: 4, chapterPositions: { 9: 4 } },
			text,
			chapters,
		);
		assert.deepEqual(result, { lastChapter: null, lastScrollOffset: 0, chapterPositions: {} });
	});

	it('maps legacy paste paragraphs by index', () => {
		const paste = 'aaa\n\nbbb';
		const result = migratePosition(
			{ type: '粘贴', chapterSchema: 1, lastChapter: 1, lastScrollOffset: 2, chapterPositions: {} },
			paste,
			splitPastedText(paste),
		);
		assert.deepEqual(result, { lastChapter: 1, lastScrollOffset: 2, chapterPositions: { 1: 2 } });
	});

	it('returns the input unchanged for current schemas', () => {
		const input = { type: 'TXT' as const, chapterSchema: 2, lastChapter: 5, lastScrollOffset: 1, chapterPositions: {} };
		assert.equal(migratePosition(input, text, chapters), input);
	});
});
