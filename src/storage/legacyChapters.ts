/**
 * v0.0.10 及之前版本的章节切分算法（chapterSchema 1），只用于迁移旧的阅读进度。
 * 不要修改这里的规则，否则旧进度会映射错位。
 */

export interface LegacyChapter {
	readonly startLine: number;
	readonly content: readonly string[];
}

const LEGACY_PATTERNS: readonly RegExp[] = [
	/^第[一二三四五六七八九十\d]+章\s*[：:-]?\s*(.+)/,
	/^第\d+章\s*[：:-]?\s*(.+)/,
	/^[一二三四五六七八九十]+、\s*(.+)/,
	/^[\d]+\.\s*(.+)/,
	/^[\d]+[\s]*[、．.]\s*(.+)/,
	/^Chapter\s+\d+\s*[:-]?\s*(.+)/i,
	/^CHAPTER\s+\d+\s*[:-]?\s*(.+)/i,
	/^={3,}\s*(.+)\s*={3,}/,
	/^-{3,}\s*(.+)\s*-{3,}/,
	/^\*{3,}\s*(.+)\s*\*{3,}/,
	/^【(.+)】$/,
	/^《(.+)》$/,
	/^(\d+)\s*[、．.]\s*(.+)/,
	/^(\d+)\s+(.+)/,
];

const LEGACY_MIN_CONTENT_LENGTH = 5;

function isLegacyHeading(line: string): boolean {
	if (LEGACY_PATTERNS.some(re => re.test(line))) {
		return true;
	}
	if (line.length > 2 && line.length < 50) {
		return /^[A-Z\s\d\-_]+$/.test(line) || /^(序言|前言|引言|结语|附录|目录|索引|参考文献|致谢)/i.test(line);
	}
	return false;
}

export function legacyExtractChapters(text: string): LegacyChapter[] {
	const chapters: { startLine: number; content: string[] }[] = [];
	text.split('\n').forEach((raw, index) => {
		const line = raw.trim();
		if (!line) {
			return;
		}
		if (isLegacyHeading(line)) {
			chapters.push({ startLine: index, content: [] });
		} else if (chapters.length > 0 && line.length > LEGACY_MIN_CONTENT_LENGTH) {
			chapters[chapters.length - 1].content.push(line);
		}
	});
	return chapters;
}

/** 旧版粘贴内容的兜底切分：按空行分段 */
export function legacyParagraphChapters(text: string): LegacyChapter[] {
	return text
		.split(/\n\s*\n/)
		.map(p => p.split('\n').filter(l => l.trim().length > 0))
		.filter(lines => lines.length > 0)
		.map(lines => ({ startLine: 0, content: lines }));
}
