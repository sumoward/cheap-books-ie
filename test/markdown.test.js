import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderMarkdown } from '../markdown.js';

test('renders the README Markdown blocks and inline syntax as HTML', () => {
  const markdown = [
    '## Setup', 'Try **this** and run `npm start`.\nOn a new line.', '',
    '- One', '- Two', '', '1. First', '2. Second', '', '```sh', 'npm start', '```', '',
    '| Variable | Value |', '| --- | --- |', '| `PORT` | 8080 |', '',
    '[Amazon](https://www.amazon.ie/?a=1&b=2)',
  ].join('\n');
  const html = renderMarkdown(markdown);
  assert.match(html, /<h2>Setup<\/h2>/);
  assert.match(html, /<p>Try <strong>this<\/strong> and run <code>npm start<\/code>\. On a new line\.<\/p>/);
  assert.match(html, /<ul><li>One<\/li><li>Two<\/li><\/ul>/);
  assert.match(html, /<ol><li>First<\/li><li>Second<\/li><\/ol>/);
  assert.match(html, /<pre><code>npm start<\/code><\/pre>/);
  assert.match(html, /<table><thead><tr><th>Variable<\/th><th>Value<\/th><\/tr><\/thead><tbody><tr><td><code>PORT<\/code><\/td><td>8080<\/td><\/tr><\/tbody><\/table>/);
  assert.match(html, /<a href="https:\/\/www\.amazon\.ie\/\?a=1&amp;b=2">Amazon<\/a>/);
});

test('escapes embedded HTML and rejects non-HTTP link schemes', () => {
  const html = renderMarkdown('<b>hello</b> [& text](data:text/html,test) `<tag>`\n\n```\n<tag>\n```');
  assert.equal(html, '<p>&lt;b&gt;hello&lt;/b&gt; [&amp; text](data:text/html,test) <code>&lt;tag&gt;</code></p>\n<pre><code>&lt;tag&gt;</code></pre>');
});
