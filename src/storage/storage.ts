import { promises as fs } from 'fs';
import * as path from 'path';
import type { Memento } from 'vscode';
import { STORAGE_KEYS } from '../constants';
import type { ReaderFile } from '../types';
import { parseCurrentFileId, parseStoredFiles, serializeFile, type StoredFile } from './records';

const PASTE_DIR = 'pastes';

/**
 * 持久化：文件列表和当前文件 id 存在 globalState；粘贴全文存成 globalStorage 下的独立文件，
 * 避免每次保存阅读进度都重写大段文本。
 */
export class StorageManager {
	private readonly pasteDir: string;
	private readonly writtenPastes = new Set<string>();

	constructor(
		private readonly state: Memento,
		storageDir: string,
		private readonly onError: (message: string, error: unknown) => void,
	) {
		this.pasteDir = path.join(storageDir, PASTE_DIR);
	}

	loadFiles(): StoredFile[] {
		return parseStoredFiles(this.state.get(STORAGE_KEYS.files));
	}

	loadCurrentFileId(): string | null {
		return parseCurrentFileId(this.state.get(STORAGE_KEYS.readingState));
	}

	/** 读取粘贴全文：兼容旧版本内联在记录中的文本 */
	async loadPasteText(record: StoredFile): Promise<string | null> {
		if (record.fullText) {
			return record.fullText;
		}
		try {
			const text = await fs.readFile(this.pastePath(record.id), 'utf8');
			this.writtenPastes.add(record.id);
			return text;
		} catch (error) {
			this.onError(`读取粘贴内容失败: ${record.name}`, error);
			return null;
		}
	}

	async save(files: readonly ReaderFile[], currentFileId: string | null): Promise<void> {
		const records = await Promise.all(files.map(async file => {
			const inline = file.type === '粘贴' && !(await this.ensurePasteWritten(file));
			return serializeFile(file, inline);
		}));
		await this.state.update(STORAGE_KEYS.files, records);
		await this.state.update(STORAGE_KEYS.readingState, { currentFileId, lastSaveTime: Date.now() });
	}

	async deletePaste(fileId: string): Promise<void> {
		this.writtenPastes.delete(fileId);
		await fs.rm(this.pastePath(fileId), { force: true }).catch(error => {
			this.onError('删除粘贴内容文件失败', error);
		});
	}

	/** 返回 true 表示粘贴全文已在磁盘上 */
	private async ensurePasteWritten(file: ReaderFile): Promise<boolean> {
		if (this.writtenPastes.has(file.id)) {
			return true;
		}
		try {
			await fs.mkdir(this.pasteDir, { recursive: true });
			await fs.writeFile(this.pastePath(file.id), file.fullText, 'utf8');
			this.writtenPastes.add(file.id);
			return true;
		} catch (error) {
			this.onError('保存粘贴内容到文件失败，改为存入 globalState', error);
			return false;
		}
	}

	private pastePath(fileId: string): string {
		// id 由插件生成，这里仍做一次清洗，防止异常数据造成路径穿越
		return path.join(this.pasteDir, `${fileId.replace(/[^a-zA-Z0-9_-]/g, '_')}.txt`);
	}
}
