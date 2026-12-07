import { strict as assert } from 'node:assert';
import * as vscode from 'vscode';

const EXTENSION_ID = 'neroneroffy.thief-reader';

suite('thief-reader 激活', () => {
	test('activates and registers all contributed commands', async () => {
		const extension = vscode.extensions.getExtension(EXTENSION_ID);
		assert.ok(extension, `未找到扩展 ${EXTENSION_ID}`);
		await extension.activate();

		const contributed: { command: string }[] = extension.packageJSON.contributes.commands;
		const registered = new Set(await vscode.commands.getCommands(true));
		const missing = contributed.map(c => c.command).filter(c => !registered.has(c));
		assert.deepEqual(missing, []);
	});

	test('navigation commands are safe without any loaded file', async () => {
		await vscode.commands.executeCommand('thief-reader.nextPage');
		await vscode.commands.executeCommand('thief-reader.toggleVisibility');
		await vscode.commands.executeCommand('thief-reader.toggleVisibility');
	});
});
