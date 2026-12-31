import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { describe, it, expect } from 'vitest';
import { ERROR_CODES } from '../../api/src/common/error-codes';
import de from '../locales/de.json';
import en from '../locales/en.json';

/** Every text as "group.key" with the values it takes. */
const flatten = (value: object, path = ''): Map<string, string> =>
  new Map(
    Object.entries(value).flatMap(([key, child]) =>
      typeof child === 'string'
        ? [[path + key, child] as [string, string]]
        : [...flatten(child as object, `${path}${key}.`)],
    ),
  );
const placeholders = (text: string) => [...new Set(text.match(/\{\{\w+\}\}|<\/?\d+>/g) ?? [])].sort();

const english = flatten(en);
const german = flatten(de);

const sources = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (name === 'node_modules' || name === 'dist') return [];
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.(test|d)\.tsx?$/.test(name) && !path.startsWith('test') ? [path] : [];
  });
const parsed = sources('.').map((path) => ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true));

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node);
  node.forEachChild((child) => walk(child, visit));
}

/** Names and technical words that are the same in every language. */
const SAME = ['MinuteMail', 'SPF:', 'DKIM:', 'DMARC:'];
const TEXT_ATTRIBUTES = ['title', 'aria-label', 'label', 'placeholder', 'alt', 'hint', 'data-label'];
const hasWords = (text: string) =>
  /\p{L}{2,}/u.test(SAME.reduce((rest, word) => rest.split(word).join(''), text));

describe('translations', () => {
  it('has every key in every language', () => {
    expect([...german.keys()].sort()).toEqual([...english.keys()].sort());
  });

  it('uses the same values and tags in every language', () => {
    for (const [key, text] of english) expect(placeholders(german.get(key) ?? ''), key).toEqual(placeholders(text));
  });

  it('has a text for every error code of the API', () => {
    for (const code of ERROR_CODES) expect(english.has(`errors.${code}`), code).toBe(true);
  });

  it('has every key that the code names', () => {
    const groups = new Set(Object.keys(en));
    const missing: string[] = [];
    for (const file of parsed) {
      walk(file, (node) => {
        if (!ts.isStringLiteralLike(node) || !/^[a-zA-Z]+\.[a-zA-Z0-9_]+$/.test(node.text)) return;
        const { text } = node;
        if (!groups.has(text.split('.')[0])) return;
        if (!english.has(text) && !english.has(`${text}_other`)) missing.push(`${file.fileName}: ${text}`);
      });
    }
    expect(missing).toEqual([]);
  });

  it('has no fixed text in the components', () => {
    const found: string[] = [];
    for (const file of parsed) {
      walk(file, (node) => {
        const report = (text: string) => hasWords(text) && found.push(`${file.fileName}: ${text.trim()}`);
        if (ts.isJsxText(node)) report(node.text.replace(/&\w+;/g, ''));
        if (ts.isJsxAttribute(node) && TEXT_ATTRIBUTES.includes(node.name.getText()) && node.initializer) {
          if (ts.isStringLiteral(node.initializer)) report(node.initializer.text);
        }
        // Texts in braces, such as {busy ? 'Saving' : 'Save'}.
        if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
          const branches = ts.isConditionalExpression(node.expression)
            ? [node.expression.whenTrue, node.expression.whenFalse]
            : [node.expression];
          for (const branch of branches) if (ts.isStringLiteralLike(branch)) report(branch.text);
        }
        if (ts.isCallExpression(node) && /^(toast(\.\w+)?|set\w*(Error|Message))$/.test(node.expression.getText())) {
          const [first] = node.arguments;
          if (first && ts.isStringLiteralLike(first)) report(first.text);
        }
      });
    }
    expect(found).toEqual([]);
  });
});
