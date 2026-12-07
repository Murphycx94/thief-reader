import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import * as iconv from 'iconv-lite';
import { decodeText } from '../../src/parsers/encoding';
import { decodeEntities, stripHtml } from '../../src/parsers/html';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileTypeOf, loadDocument } from '../../src/parsers/index';
import { formatTimestamp, generatePasteName } from '../../src/parsers/paste';

describe('decodeText', () => {
	const sample = '第一章 风起';

	it('decodes plain UTF-8', () => {
		assert.equal(decodeText(Buffer.from(sample, 'utf8')), sample);
	});

	it('strips the UTF-8 BOM', () => {
		assert.equal(decodeText(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(sample)])), sample);
	});

	it('decodes UTF-16 with BOM in both byte orders', () => {
		const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(sample, 'utf16le')]);
		const be = Buffer.concat([Buffer.from([0xfe, 0xff]), iconv.encode(sample, 'utf-16be')]);
		assert.equal(decodeText(le), sample);
		assert.equal(decodeText(be), sample);
	});

	it('falls back to GB18030 for GBK encoded files', () => {
		assert.equal(decodeText(iconv.encode(sample, 'gbk')), sample);
	});
});

describe('decodeEntities', () => {
	it('decodes numeric, hex and named entities in a single pass', () => {
		assert.equal(decodeEntities('&#20013;&#x6587;'), '中文');
		assert.equal(decodeEntities('&lt;b&gt; &quot;x&quot; &hellip;'), '<b> "x" …');
		assert.equal(decodeEntities('&amp;lt;'), '&lt;');
	});

	it('leaves unknown or invalid entities untouched', () => {
		assert.equal(decodeEntities('&unknown;'), '&unknown;');
		assert.equal(decodeEntities('&#0;'), '&#0;');
		assert.equal(decodeEntities('&#x110000;'), '&#x110000;');
	});
});

describe('stripHtml', () => {
	it('keeps text, drops scripts and turns paragraphs into blank lines', () => {
		const html = '<p>Hello&nbsp;<b>World</b></p><script>alert(1)</script><p>二</p>';
		assert.equal(stripHtml(html), 'Hello World\n\n二');
	});

	it('removes images, media, comments and image URLs', () => {
		const html = '<div>a<img src="x.png">b</div><!-- c --><svg><text>d</text></svg>e https://x.com/i.png';
		assert.equal(stripHtml(html), 'ab\ne');
	});

	it('converts line breaks and collapses whitespace', () => {
		assert.equal(stripHtml('a<br/>b   c<br>\n\n\n\nd'), 'a\nb c\n\nd');
	});
});

describe('fileTypeOf', () => {
	it('maps supported extensions case-insensitively', () => {
		assert.equal(fileTypeOf('/a/b.PDF'), 'PDF');
		assert.equal(fileTypeOf('b.txt'), 'TXT');
		assert.equal(fileTypeOf('b.epub'), 'EPUB');
		assert.equal(fileTypeOf('b.docx'), null);
	});
});

describe('paste naming', () => {
	const time = new Date(2024, 0, 2, 3, 4, 5).getTime();

	it('formats local timestamps with zero padding', () => {
		assert.equal(formatTimestamp(time), '2024-01-02 03:04:05');
	});

	it('uses the first ten characters with collapsed whitespace', () => {
		assert.equal(generatePasteName('  hello   world  this is long ', time), '[粘贴内容]hello worl...（2024-01-02 03:04:05）');
		assert.equal(generatePasteName('你好', time), '[粘贴内容]你好（2024-01-02 03:04:05）');
		assert.equal(generatePasteName('   ', time), '[粘贴内容]（空）（2024-01-02 03:04:05）');
	});
});

describe('loadDocument', () => {
	it('reads GBK text files and splits them into chapters', async () => {
		const dir = await mkdtemp(join(tmpdir(), 'thief-reader-'));
		try {
			const file = join(dir, 'book.txt');
			await writeFile(file, iconv.encode('第一章 风起\n天色渐晚。', 'gbk'));
			const doc = await loadDocument(file);
			assert.equal(doc.type, 'TXT');
			assert.equal(doc.pages, 1);
			assert.deepEqual(doc.chapters.map(c => c.title), ['第一章 风起']);
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});

	it('rejects unsupported extensions', async () => {
		await assert.rejects(loadDocument('/tmp/a.docx'), /不支持的文件格式: \.docx/);
	});
});
