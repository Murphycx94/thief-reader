import * as vscode from 'vscode';
import { errorMessage } from './util';

/** 输出到「输出 → thief-reader」面板，替代 console.* */
export class Logger implements vscode.Disposable {
	private readonly channel = vscode.window.createOutputChannel('thief-reader');

	info(message: string): void {
		this.write('INFO', message);
	}

	warn(message: string): void {
		this.write('WARN', message);
	}

	error(message: string, error?: unknown): void {
		this.write('ERROR', error === undefined ? message : `${message}: ${errorMessage(error)}`);
		if (error instanceof Error && error.stack) {
			this.channel.appendLine(error.stack);
		}
	}

	dispose(): void {
		this.channel.dispose();
	}

	private write(level: string, message: string): void {
		this.channel.appendLine(`[${new Date().toISOString()}] [${level}] ${message}`);
	}
}
