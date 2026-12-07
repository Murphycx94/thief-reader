import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
	chapterText,
	createChunkChapters,
	createParagraphChapters,
	extractChapters,
	isContentLine,
	matchHeading,
	splitFileText,
	splitPastedText,
} from '../../src/parsers/chapters';

describe('matchHeading', () => {
	it('recognizes numbered Chinese chapter headings and normalizes whitespace', () => {
		assert.equal(matchHeading('第一章 风起'), '第一章 风起');
		assert.equal(matchHeading('第12回  大闹天宫'), '第12回 大闹天宫');
	});

	it('recognizes English, decorated and special headings', () => {
		assert.equal(matchHeading('Chapter 3 The End'), 'Chapter 3 The End');
		assert.equal(matchHeading('===序幕==='), '序幕');
		assert.equal(matchHeading('序章 开始'), '序章 开始');
		assert.equal(matchHeading('PROLOGUE'), 'PROLOGUE');
	});

	it('recognizes short weak headings', () => {
		assert.equal(matchHeading('一、总论'), '一、总论');
		assert.equal(matchHeading('【番外】'), '【番外】');
	});

	it('rejects body text that merely looks like a heading', () => {
		assert.equal(matchHeading('第一章的故事告诉我们，'), null);
		assert.equal(matchHeading('2024年我们去了北京'), null);
		assert.equal(matchHeading('3. 他说他会来的。'), null);
		assert.equal(matchHeading('序列号很重要'), null);
		assert.equal(matchHeading('OK'), null);
		assert.equal(matchHeading('第一章 '.padEnd(50, '长')), null);
		assert.equal(matchHeading(''), null);
	});
});

describe('isContentLine', () => {
	it('drops empty lines and page numbers but keeps short dialogue', () => {
		assert.equal(isContentLine(''), false);
		assert.equal(isContentLine('12'), false);
		assert.equal(isContentLine('- 12 -'), false);
		assert.equal(isContentLine('嗯'), true);
	});
});

describe('extractChapters', () => {
	it('keeps the preamble, short lines and line numbers of headings', () => {
		const text = '前言部分\n\n第一章 开始\n他来了。\n嗯\n\n12\n第二章 结束\n终于。';
		assert.deepEqual(extractChapters(text), [
			{ title: '开篇', startLine: 0, content: ['前言部分'] },
			{ title: '第一章 开始', startLine: 2, content: ['他来了。', '嗯'] },
			{ title: '第二章 结束', startLine: 7, content: ['终于。'] },
		]);
	});

	it('drops chapters without content such as table-of-contents entries', () => {
		assert.deepEqual(extractChapters('第一章 A\r\n第二章 B\r\n正文'), [
			{ title: '第二章 B', startLine: 1, content: ['正文'] },
		]);
	});

	it('returns an empty array when no heading is found', () => {
		assert.deepEqual(extractChapters('只是一段话\n又一段话'), []);
	});
});

describe('fallback splitting', () => {
	it('splits files into chunks on line boundaries', () => {
		const chapters = createChunkChapters('aaaa\nbbbb\ncccc', 8);
		assert.deepEqual(chapters.map(c => c.title), ['第 1 部分', '第 2 部分']);
		assert.deepEqual(chapters.map(c => c.content), [['aaaa', 'bbbb'], ['cccc']]);
	});

	it('returns a single empty chapter for empty text', () => {
		assert.deepEqual(createChunkChapters(''), [{ title: '（空内容）', startLine: 0, content: [] }]);
		assert.deepEqual(createParagraphChapters('  \n '), [{ title: '（空内容）', startLine: 0, content: [] }]);
	});

	it('splits pasted text into paragraphs titled by their first characters', () => {
		const chapters = createParagraphChapters('第一段很长很长很长很长很长\n第二行\n\n短段');
		assert.deepEqual(chapters, [
			{ title: '第一段很长很长很长很...', startLine: 0, content: ['第一段很长很长很长很长很长', '第二行'] },
			{ title: '短段', startLine: 0, content: ['短段'] },
		]);
	});

	it('chooses the right fallback for files and pastes', () => {
		assert.equal(splitFileText('甲\n\n乙')[0].title, '第 1 部分');
		assert.equal(splitPastedText('甲\n\n乙').length, 2);
		assert.equal(splitFileText('第一章 A\n正文')[0].title, '第一章 A');
	});
});

describe('chapterText', () => {
	it('joins content with newlines and handles missing chapters', () => {
		assert.equal(chapterText({ title: 't', startLine: 0, content: ['a', 'b'] }), 'a\nb');
		assert.equal(chapterText(null), '');
		assert.equal(chapterText(undefined), '');
	});
});
