import {defineConfig} from 'oxfmt'

// https://oxc.rs/docs/guide/usage/formatter/config-file-reference.html
export default defineConfig({
	useTabs: true,
	semi: false,
	singleQuote: true,
	bracketSpacing: false,
	sortImports: {newlinesBetween: false},
	trailingComma: 'all',
	arrowParens: 'always',
	printWidth: 120,
	insertFinalNewline: true,
	ignorePatterns: ['dist/**'],
})
