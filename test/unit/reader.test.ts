import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
	createFileId,
	createLocalFile,
	createPasteFile,
	fileFromRecord,
	mergeReloadedFile,
	withParsedDocument,
} from '../../src/reader/fileFactory';
import { DEFAULT_TOOLTIP, formatStatus, statusColor } from '../../src/reader/statusText';
import { serializeFile } from '../../src/storage/records';
import type { ParsedDocument } from '../../src/types';
import { NOW, chapter, makeFile } from './fixtures';

const parsed: ParsedDocument = {
	type: 'TXT',
	fullText: '第一章 A\n正文',
	chapters: [chapter('第一章 A', ['正文'])],
	pages: 1,
};

describe('formatStatus', () => {
	it('shows only the snippet and puts the title in the tooltip', () => {
		assert.deepEqual(formatStatus('第一章', 'abc\n  def', 0), {
			text: 'abc def',
			tooltip: `第一章\n${DEFAULT_TOOLTIP}`,
		});
	});

	it('adds a progress indicator for long chapters', () => {
		const status = formatStatus('t', 'x'.repeat(200), 150);
		assert.equal(status.text, 'x'.repeat(50));
		assert.equal(status.tooltip, `t [150-200/200]\n${DEFAULT_TOOLTIP}`);
	});

	it('maps opacity to a gray rgba color', () => {
		assert.equal(statusColor(50), 'rgba(135, 135, 135, 0.50)');
		assert.equal(statusColor(100), 'rgba(135, 135, 135, 1.00)');
	});
});

describe('fileFactory', () => {
	it('creates unique ids', () => {
		assert.notEqual(createFileId(NOW), createFileId(NOW));
	});

	it('creates local files without persisting their text', () => {
		const file = createLocalFile('id', 'a.txt', '/a.txt', parsed, NOW);
		assert.equal(file.fullText, '');
		assert.equal(file.chapters, parsed.chapters);
		assert.equal(file.chapterSchema, 2);
	});

	it('creates paste files split into paragraphs', () => {
		const file = createPasteFile('p', '甲\n\n乙', NOW);
		assert.equal(file.type, '粘贴');
		assert.equal(file.fullText, '甲\n\n乙');
		assert.deepEqual(file.chapters?.map(c => c.title), ['甲', '乙']);
	});

	it('restores local files lazily and pastes eagerly', () => {
		const local = serializeFile(makeFile({ lastChapter: 0 }), false);
		assert.equal(fileFromRecord(local, 'active', null).chapters, null);
		assert.deepEqual(fileFromRecord(local, 'missing', null).chapters, []);

		const paste = serializeFile(makeFile({ type: '粘贴', path: '', lastChapter: 1, lastScrollOffset: 1 }), false);
		const restored = fileFromRecord(paste, 'active', '甲\n\n乙');
		assert.equal(restored.chapters?.length, 2);
		assert.equal(restored.lastChapter, 1);
		assert.equal(restored.fullText, '甲\n\n乙');
	});

	it('keeps the reading position when a parsed document still has the chapter', () => {
		const file = withParsedDocument(makeFile({ chapters: null, lastChapter: 0, lastScrollOffset: 1 }), parsed);
		assert.equal(file.lastChapter, 0);
		assert.equal(file.lastScrollOffset, 1);
		assert.equal(file.pages, 1);
	});

	it('reports a reset when a reloaded file has fewer chapters', () => {
		const { file, positionReset } = mergeReloadedFile(makeFile({ lastChapter: 1, lastScrollOffset: 2 }), parsed);
		assert.equal(positionReset, true);
		assert.equal(file.lastChapter, null);
		assert.equal(file.lastScrollOffset, 0);
	});
});
