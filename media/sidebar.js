// @ts-check
(function () {
	'use strict';

	// @ts-ignore acquireVsCodeApi 由 webview 宿主注入
	const vscode = acquireVsCodeApi();

	/** @param {string} id */
	const byId = id => /** @type {HTMLElement} */ (document.getElementById(id));

	const fileList = byId('file-list');
	const fileEmpty = byId('file-empty');
	const chapterList = byId('chapter-list');
	const chapterEmpty = byId('chapter-empty');
	const textarea = /** @type {HTMLTextAreaElement} */ (byId('paste-textarea'));
	const slider = /** @type {HTMLInputElement} */ (byId('opacity-slider'));
	const sliderValue = byId('opacity-value');

	const STATUS_LABELS = { missing: '(文件不存在)', error: '(解析失败)' };

	let renderedChaptersKey = '';
	/** @type {number | null} */
	let renderedActiveChapter = null;

	/** @param {string} tag @param {string} [className] @param {string} [text] */
	function el(tag, className, text) {
		const node = document.createElement(tag);
		if (className) {
			node.className = className;
		}
		if (text !== undefined) {
			node.textContent = text;
		}
		return node;
	}

	/**
	 * @param {Array<{id: string, name: string, type: string, status: 'active' | 'missing' | 'error'}>} files
	 * @param {string | null} currentFileId
	 */
	function renderFiles(files, currentFileId) {
		const items = files.map(file => {
			const disabled = file.status !== 'active';
			const li = el('li', 'file-item');
			li.classList.toggle('active', file.id === currentFileId);
			li.classList.toggle('disabled', disabled);

			const select = /** @type {HTMLButtonElement} */ (el('button', 'file-select'));
			select.type = 'button';
			select.dataset.action = 'selectFile';
			select.dataset.fileId = file.id;
			select.disabled = disabled;
			select.title = file.name;
			if (disabled) {
				select.append(el('span', 'file-warning', '⚠️ '));
			}
			select.append(el('span', 'file-name', file.name), el('span', 'file-type', `[${file.type}]`));
			if (disabled) {
				select.append(el('span', 'file-status', STATUS_LABELS[file.status]));
			}

			const remove = /** @type {HTMLButtonElement} */ (el('button', 'btn-remove', '删除'));
			remove.type = 'button';
			remove.dataset.action = 'removeFile';
			remove.dataset.fileId = file.id;
			remove.setAttribute('aria-label', `删除 ${file.name}`);

			li.append(select, remove);
			return li;
		});
		fileList.replaceChildren(...items);
		fileEmpty.hidden = files.length > 0;
	}

	/** @param {string[]} titles */
	function renderChapters(titles) {
		const items = titles.map((title, index) => {
			const li = el('li', 'chapter-item');
			const button = /** @type {HTMLButtonElement} */ (el('button', 'chapter-button', title));
			button.type = 'button';
			button.dataset.index = String(index);
			li.append(button);
			return li;
		});
		chapterList.replaceChildren(...items);
		chapterEmpty.hidden = titles.length > 0;
		renderedActiveChapter = null;
	}

	/** @param {number | null} index */
	function highlightChapter(index) {
		if (index === renderedActiveChapter) {
			return;
		}
		renderedActiveChapter = index;
		chapterList.querySelectorAll('.chapter-item.active').forEach(item => item.classList.remove('active'));
		if (index === null) {
			return;
		}
		const item = chapterList.children[index];
		if (item) {
			item.classList.add('active');
			item.scrollIntoView({ block: 'nearest' });
		}
	}

	/** @param {number} value */
	function renderOpacity(value) {
		slider.value = String(value);
		sliderValue.textContent = String(value);
	}

	window.addEventListener('message', event => {
		const message = event.data;
		if (!message || message.command !== 'state') {
			return;
		}
		renderFiles(message.files, message.currentFileId);
		if (Array.isArray(message.chapterTitles) && message.chaptersKey !== renderedChaptersKey) {
			renderedChaptersKey = message.chaptersKey;
			renderChapters(message.chapterTitles);
		}
		highlightChapter(message.activeChapter);
		renderOpacity(message.opacity);
	});

	fileList.addEventListener('click', event => {
		const target = /** @type {HTMLElement} */ (event.target);
		const button = /** @type {HTMLButtonElement | null} */ (target.closest('button[data-action]'));
		if (button && !button.disabled) {
			vscode.postMessage({ command: button.dataset.action, fileId: button.dataset.fileId });
		}
	});

	chapterList.addEventListener('click', event => {
		const target = /** @type {HTMLElement} */ (event.target);
		const button = /** @type {HTMLButtonElement | null} */ (target.closest('button[data-index]'));
		if (button) {
			vscode.postMessage({ command: 'selectChapter', index: Number(button.dataset.index) });
		}
	});

	byId('pick-file').addEventListener('click', () => vscode.postMessage({ command: 'pickFile' }));
	byId('cleanup').addEventListener('click', () => vscode.postMessage({ command: 'cleanupMissingFiles' }));

	byId('load-paste').addEventListener('click', () => {
		const content = textarea.value.trim();
		if (content.length > 0) {
			vscode.postMessage({ command: 'loadPaste', content });
			textarea.value = '';
		}
	});

	slider.addEventListener('input', () => {
		const value = parseInt(slider.value, 10);
		sliderValue.textContent = String(value);
		vscode.postMessage({ command: 'setOpacity', value });
	});

	vscode.postMessage({ command: 'ready' });
})();
