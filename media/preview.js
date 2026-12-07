// @ts-check
(function () {
	'use strict';

	/** 高亮长度与状态栏显示长度一致 */
	const HIGHLIGHT_LENGTH = 80;
	const MARKER_HIDE_DELAY = 500;
	const INITIAL_MARKER_DURATION = 2000;
	const INITIAL_SYNC_DELAY = 600;

	// @ts-ignore acquireVsCodeApi 由 webview 宿主注入
	const vscode = acquireVsCodeApi();

	const titleEl = /** @type {HTMLElement} */ (document.getElementById('chapterTitle'));
	const contentEl = /** @type {HTMLElement} */ (document.getElementById('content'));
	const wrapper = /** @type {HTMLElement} */ (document.getElementById('contentWrapper'));
	const marker = /** @type {HTMLElement} */ (document.getElementById('positionMarker'));
	const slider = /** @type {HTMLInputElement} */ (document.getElementById('popup-opacity-slider'));
	const sliderValue = /** @type {HTMLElement} */ (document.getElementById('popup-opacity-value'));
	const closeButton = /** @type {HTMLElement} */ (document.getElementById('closeButton'));

	const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	let fullText = '';
	let markerTimer = 0;
	let scrollFrame = 0;

	function closePreview() {
		vscode.postMessage({ type: 'hide' });
	}

	/** @param {number} opacity */
	function applyTextOpacity(opacity) {
		contentEl.style.opacity = (opacity / 100).toFixed(2);
		slider.value = String(opacity);
		sliderValue.textContent = String(opacity);
	}

	function scrollRatioOffset() {
		const range = wrapper.scrollHeight - wrapper.clientHeight;
		const ratio = range > 0 ? wrapper.scrollTop / range : 0;
		return Math.floor(ratio * fullText.length);
	}

	/** 计算可视区域顶部第一个字符在全文中的偏移 */
	function charOffsetAtTop() {
		if (!fullText) {
			return 0;
		}
		const contentRect = contentEl.getBoundingClientRect();
		const wrapperRect = wrapper.getBoundingClientRect();
		if (wrapperRect.top - contentRect.top <= 0) {
			return 0;
		}
		const range = document.caretRangeFromPoint(contentRect.left + 10, wrapperRect.top + 5);
		if (!range) {
			return scrollRatioOffset();
		}
		const walker = document.createTreeWalker(contentEl, NodeFilter.SHOW_TEXT);
		let offset = 0;
		for (let node = walker.nextNode(); node; node = walker.nextNode()) {
			if (node === range.startContainer) {
				return offset + range.startOffset;
			}
			offset += (node.textContent || '').length;
		}
		return scrollRatioOffset();
	}

	function reportPosition() {
		vscode.postMessage({ type: 'scrollPositionChanged', charOffset: charOffsetAtTop() });
	}

	/** @param {number} top @param {number} duration */
	function flashMarker(top, duration) {
		marker.style.transform = `translateY(${top}px)`;
		marker.classList.add('visible');
		clearTimeout(markerTimer);
		markerTimer = window.setTimeout(() => marker.classList.remove('visible'), duration);
	}

	wrapper.addEventListener('scroll', () => {
		if (scrollFrame) {
			return;
		}
		scrollFrame = requestAnimationFrame(() => {
			scrollFrame = 0;
			flashMarker(wrapper.scrollTop, MARKER_HIDE_DELAY);
			reportPosition();
		});
	});

	slider.addEventListener('input', () => {
		const value = parseInt(slider.value, 10);
		applyTextOpacity(value);
		vscode.postMessage({ type: 'popupOpacityChanged', value });
	});

	closeButton.addEventListener('click', closePreview);

	document.addEventListener('keydown', event => {
		if (event.key === 'Escape') {
			closePreview();
		}
	});

	/** @param {string} text @param {string} [className] */
	function span(text, className) {
		const el = document.createElement('span');
		el.textContent = text;
		if (className) {
			el.className = className;
		}
		return el;
	}

	/** @param {{ chapterTitle: string, fullContent: string, currentOffset: number }} data */
	function render(data) {
		titleEl.textContent = data.chapterTitle;
		fullText = data.fullContent || '';

		const offset = Math.max(0, Math.min(data.currentOffset || 0, fullText.length));
		const highlight = fullText.slice(offset, offset + HIGHLIGHT_LENGTH);
		const current = span(highlight, 'reading-position');

		contentEl.replaceChildren(
			span(fullText.slice(0, offset)),
			current,
			span(fullText.slice(offset + highlight.length)),
		);

		requestAnimationFrame(() => {
			current.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
			const top = current.getBoundingClientRect().top - wrapper.getBoundingClientRect().top + wrapper.scrollTop;
			flashMarker(top, INITIAL_MARKER_DURATION);

			// 平滑滚动结束后再上报一次精确位置
			window.setTimeout(() => {
				const calculated = charOffsetAtTop();
				vscode.postMessage({ type: 'scrollPositionChanged', charOffset: calculated > 0 ? calculated : offset });
			}, INITIAL_SYNC_DELAY);
		});
	}

	window.addEventListener('message', event => {
		const message = event.data;
		if (message && message.type === 'updateChapterPreview' && message.data) {
			render(message.data);
			if (typeof message.popupTextOpacity === 'number') {
				applyTextOpacity(message.popupTextOpacity);
			}
		}
	});

	vscode.postMessage({ type: 'ready' });
})();
