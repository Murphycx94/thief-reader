import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
	{
		ignores: ['out/**', 'node_modules/**', '.vscode-test/**', 'extension.js'],
	},
	{
		files: ['src/**/*.ts', 'test/**/*.ts'],
		extends: [tseslint.configs.recommended],
		rules: {
			'@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
			'no-console': 'warn',
			eqeqeq: 'warn',
			curly: 'warn',
		},
	},
	{
		files: ['media/**/*.js'],
		languageOptions: {
			ecmaVersion: 2022,
			sourceType: 'script',
			globals: { ...globals.browser, acquireVsCodeApi: 'readonly' },
		},
		rules: {
			'no-undef': 'warn',
			'no-unused-vars': 'warn',
			'no-console': 'warn',
		},
	},
);
