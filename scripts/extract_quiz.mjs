// 从一篇自测页 HTML 里抽出 questions 数组，输出 JSON 到 stdout。
// 用法：node scripts/extract_quiz.mjs <自测页.html>
// 说明：题目是写在页面里的 JS 对象字面量，用括号配对 + 字符串跳过的方式截取，再求值。
import fs from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node extract_quiz.mjs <file.html>');
  process.exit(2);
}

const src = fs.readFileSync(file, 'utf8');
const decl = src.search(/const\s+(?:questions|QUESTIONS|QUIZ_?ITEMS|quizItems)\s*=/i);
if (decl < 0) {
  console.log('[]');
  process.exit(0);
}

const start = src.indexOf('[', decl);
let depth = 0;
let quote = null;
let escaped = false;
let end = start;

for (; end < src.length; end++) {
  const ch = src[end];
  if (quote) {
    if (escaped) { escaped = false; continue; }
    if (ch === '\\') { escaped = true; continue; }
    if (ch === quote) quote = null;
    continue;
  }
  if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
  if (ch === '[' || ch === '{') depth++;
  else if (ch === ']' || ch === '}') {
    depth--;
    if (depth === 0 && ch === ']') { end++; break; }
  }
}

const literal = src.slice(start, end);
let questions;
try {
  questions = new Function(`return ${literal}`)();
} catch (err) {
  console.error(`parse failed: ${file}: ${err.message}`);
  process.exit(1);
}

const cleaned = questions.map((q) => ({
  tag: q.tag ?? '',
  q: q.q ?? '',
  opts: Array.isArray(q.opts) ? q.opts : [],
  ans: q.ans,
  exp: q.exp ?? '',
  lab: q.lab ?? '',
}));

process.stdout.write(JSON.stringify(cleaned));
