import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { MAX_PASTE_LENGTH } from '../../src/constants';
import { parsePreviewMessage, parseSidebarMessage } from '../../src/views/messages';
import { buildWebviewHtml, createNonce, escapeHtml } from '../../src/views/webviewHtml';

describe('escapeHtml', () => {
	it('escapes all HTML-significant characters', () => {
		assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
	});
});

describe('buildWebviewHtml', () => {
	const html = buildWebviewHtml({
		title: '<t>',
		cspSource: 'vscode-resource:',
		styleUri: 's.css',
		scriptUri: 'a.js?x="1"',
		body: '<main></main>',
		nonce: 'abc123',
	});

	it('locks scripts to the nonce and forbids everything else by default', () => {
		assert.match(html, /default-src 'none'/);
		assert.match(html, /script-src 'nonce-abc123'/);
		assert.doesNotMatch(html, /unsafe-inline|unsafe-eval/);
		assert.match(html, /<script nonce="abc123" src="a\.js\?x=&quot;1&quot;"><\/script>/);
	});

	it('escapes the title', () => {
		assert.match(html, /<title>&lt;t&gt;<\/title>/);
	});

	it('generates random alphanumeric nonces', () => {
		const nonce = createNonce();
		assert.match(nonce, /^[a-zA-Z0-9]{16,}$/);
		assert.notEqual(nonce, createNonce());
	});
});

describe('parseSidebarMessage', () => {
	it('accepts well-formed messages', () => {
		assert.deepEqual(parseSidebarMessage({ command: 'ready' }), { command: 'ready' });
		assert.deepEqual(parseSidebarMessage({ command: 'selectFile', fileId: 'a', extra: 1 }), { command: 'selectFile', fileId: 'a' });
		assert.deepEqual(parseSidebarMessage({ command: 'selectChapter', index: 2 }), { command: 'selectChapter', index: 2 });
		assert.deepEqual(parseSidebarMessage({ command: 'loadPaste', content: 'x' }), { command: 'loadPaste', content: 'x' });
		assert.deepEqual(parseSidebarMessage({ command: 'setOpacity', value: 40 }), { command: 'setOpacity', value: 40 });
	});

	it('rejects malformed or unknown messages', () => {
		assert.equal(parseSidebarMessage(null), null);
		assert.equal(parseSidebarMessage('ready'), null);
		assert.equal(parseSidebarMessage({ command: 'eval' }), null);
		assert.equal(parseSidebarMessage({ command: 'removeFile', fileId: 1 }), null);
		assert.equal(parseSidebarMessage({ command: 'selectChapter', index: '1' }), null);
		assert.equal(parseSidebarMessage({ command: 'setOpacity', value: Number.NaN }), null);
		assert.equal(parseSidebarMessage({ command: 'loadPaste', content: 'x'.repeat(MAX_PASTE_LENGTH + 1) }), null);
	});
});

describe('parsePreviewMessage', () => {
	it('accepts well-formed messages', () => {
		assert.deepEqual(parsePreviewMessage({ type: 'hide' }), { type: 'hide' });
		assert.deepEqual(parsePreviewMessage({ type: 'scrollPositionChanged', charOffset: 3 }), { type: 'scrollPositionChanged', charOffset: 3 });
		assert.deepEqual(parsePreviewMessage({ type: 'popupOpacityChanged', value: 50 }), { type: 'popupOpacityChanged', value: 50 });
	});

	it('rejects malformed or unknown messages', () => {
		assert.equal(parsePreviewMessage(undefined), null);
		assert.equal(parsePreviewMessage({ type: 'scrollPositionChanged', charOffset: Infinity }), null);
		assert.equal(parsePreviewMessage({ type: 'popupOpacityChanged' }), null);
		assert.equal(parsePreviewMessage({ type: 'other' }), null);
	});
});
