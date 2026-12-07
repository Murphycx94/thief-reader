import { promises as fs } from 'fs';
import * as path from 'path';
import type { FileType, ParsedDocument } from '../types';
import { splitFileText } from './chapters';
import { decodeText } from './encoding';
import { parseEpub, type WarnFn } from './epub';
import { parsePdf } from './pdf';

const LINES_PER_PAGE = 50;

const EXTENSION_TYPES: Readonly<Record<string, FileType>> = {
	'.pdf': 'PDF',
	'.txt': 'TXT',
	'.epub': 'EPUB',
};

export const SUPPORTED_EXTENSIONS = Object.keys(EXTENSION_TYPES).map(ext => ext.slice(1));

export function fileTypeOf(filePath: string): FileType | null {
	return EXTENSION_TYPES[path.extname(filePath).toLowerCase()] ?? null;
}

/**
 * 读取并解析本地文件（异步，不阻塞扩展宿主）。
 */
export async function loadDocument(filePath: string, warn?: WarnFn): Promise<ParsedDocument> {
	const type = fileTypeOf(filePath);
	switch (type) {
		case 'PDF': {
			const { text, pages } = await parsePdf(await fs.readFile(filePath));
			return { type, fullText: text, chapters: splitFileText(text), pages };
		}
		case 'TXT': {
			const text = decodeText(await fs.readFile(filePath));
			const pages = Math.ceil(text.split('\n').length / LINES_PER_PAGE);
			return { type, fullText: text, chapters: splitFileText(text), pages };
		}
		case 'EPUB':
			return parseEpub(filePath, warn);
		default:
			throw new Error(`不支持的文件格式: ${path.extname(filePath) || '(无扩展名)'}`);
	}
}
