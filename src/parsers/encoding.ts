import * as iconv from 'iconv-lite';

/**
 * 把 TXT 文件字节解码成字符串。
 *
 * 顺序：BOM（UTF-8 / UTF-16LE / UTF-16BE）→ 严格 UTF-8 → GB18030。
 * GB18030 是 GBK / GB2312 的超集，覆盖了绝大多数非 UTF-8 的中文 TXT。
 */
export function decodeText(buffer: Uint8Array): string {
	if (hasPrefix(buffer, [0xef, 0xbb, 0xbf])) {
		return new TextDecoder('utf-8').decode(buffer.subarray(3));
	}
	if (hasPrefix(buffer, [0xff, 0xfe])) {
		return new TextDecoder('utf-16le').decode(buffer.subarray(2));
	}
	if (hasPrefix(buffer, [0xfe, 0xff])) {
		return iconv.decode(Buffer.from(buffer.subarray(2)), 'utf-16be');
	}

	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
	} catch {
		return iconv.decode(Buffer.from(buffer), 'gb18030');
	}
}

function hasPrefix(buffer: Uint8Array, prefix: readonly number[]): boolean {
	return buffer.length >= prefix.length && prefix.every((byte, i) => buffer[i] === byte);
}
