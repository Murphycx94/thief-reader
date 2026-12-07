// 直接引用 lib 入口：pdf-parse 的 index.js 在 module.parent 缺失时会进入调试模式去读测试文件。
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (data: Buffer) => Promise<{ text: string; numpages: number }>;

export interface PdfText {
	readonly text: string;
	readonly pages: number;
}

export async function parsePdf(buffer: Buffer): Promise<PdfText> {
	const result = await pdfParse(buffer);
	return { text: result.text, pages: result.numpages };
}
