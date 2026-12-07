export const EXTENSION_ID = 'thief-reader';

/** 状态栏一次显示的字符数 */
export const STATUS_BAR_DISPLAY_LENGTH = 80;
/** 翻页时前进的比例：保留 20% 的旧内容，方便衔接上下文 */
const PAGE_RATIO = 0.8;
/** Alt + 左/右 每次翻页的字符数（显示长度的 80%） */
export const PAGE_STEP = Math.round(STATUS_BAR_DISPLAY_LENGTH * PAGE_RATIO);

export const OPACITY_RANGE = { min: 5, max: 100 } as const;
export const POPUP_OPACITY_RANGE = { min: 10, max: 100 } as const;

/** 状态的保存防抖时间 */
export const SAVE_DEBOUNCE_MS = 500;

/** 粘贴内容上限，防止异常大的输入拖垮插件 */
export const MAX_PASTE_LENGTH = 20 * 1024 * 1024;

/** 当前章节切分算法版本。修改切分规则时递增，并在 storage/migration.ts 中处理迁移。 */
export const CHAPTER_SCHEMA = 2;

export const CONFIG_KEYS = {
	statusBarOpacity: 'statusBarOpacity',
	popupTextOpacity: 'popupTextOpacity',
} as const;

export const STORAGE_KEYS = {
	files: 'thief-reader.files',
	readingState: 'thief-reader.readingState',
} as const;

export const CONTEXT_HAS_CONTENT = 'thief-reader.hasContent';

export const COMMANDS = {
	open: 'thief-reader.open',
	previousPage: 'thief-reader.previousPage',
	nextPage: 'thief-reader.nextPage',
	previousChapter: 'thief-reader.previousChapter',
	nextChapter: 'thief-reader.nextChapter',
	toggleVisibility: 'thief-reader.toggleVisibility',
	toggleChapterPreview: 'thief-reader.toggleChapterPreview',
	showHoverPreview: 'thief-reader.showHoverPreview',
	hideHoverPreview: 'thief-reader.hideHoverPreview',
} as const;

export const VIEW_ID = 'thief-reader-main';
export const VIEW_CONTAINER_COMMAND = 'workbench.view.extension.thief-reader-explorer';
