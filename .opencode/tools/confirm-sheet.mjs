#!/usr/bin/env node
// 确认单本地小服务（零依赖）：
//   node .opencode/tools/confirm-sheet.mjs <sheet.json> [--port 4322] [--out <answers.json>] [--stay]
// 读取确认单 JSON，渲染为本地网页（选择题 + 补充输入），用户提交后把答案写入
// answers.json / answers.md（默认与 sheet.json 同目录）并自动退出。
// 仅监听 127.0.0.1，不对外网开放。

import http from "node:http";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

function usage() {
  console.log(
    [
      "用法: node .opencode/tools/confirm-sheet.mjs <sheet.json> [--port 4322] [--out <answers.json>] [--stay]",
      "",
      "sheet.json 格式:",
      '{ "id": "FEAT-002", "title": "需求分析单",',
      '  "summary": ["需求复述：...", "现状：...", "影响面：...", "根因：..."],',
      '  "questions": [',
      '    { "id": "q1", "title": "复述是否准确？", "type": "single", "options": ["准确", "需修正"], "allowOther": false, "required": true },',
      '    { "id": "q2", "title": "本期范围", "type": "multi", "options": ["A", "B"], "allowOther": true, "required": true },',
      '    { "id": "q3", "title": "补充说明", "type": "text", "required": false }',
      "  ] }",
    ].join("\n"),
  );
}

const argv = process.argv.slice(2);
if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
  usage();
  process.exit(argv.length === 0 ? 1 : 0);
}

let sheetPath = null;
let port = 4322;
let portExplicit = false;
let outPath = null;
let stay = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--port") {
    port = Number.parseInt(argv[++i], 10);
    portExplicit = true;
  } else if (a === "--out") {
    outPath = argv[++i];
  } else if (a === "--stay") {
    stay = true;
  } else if (!a.startsWith("--")) {
    sheetPath = a;
  }
}
if (!sheetPath) {
  usage();
  process.exit(1);
}
if (!Number.isInteger(port) || port <= 0 || port > 65535) {
  console.error("无效端口:", port);
  process.exit(1);
}

let sheet;
try {
  sheet = JSON.parse(readFileSync(sheetPath, "utf8"));
} catch (err) {
  console.error("读取确认单 JSON 失败:", sheetPath, String(err));
  process.exit(1);
}
if (!sheet || !Array.isArray(sheet.questions) || sheet.questions.length === 0) {
  console.error("确认单需要非空的 questions 数组:", sheetPath);
  process.exit(1);
}

const absSheet = path.resolve(sheetPath);
const absOut = outPath
  ? path.resolve(outPath)
  : path.join(path.dirname(absSheet), "answers.json");
const absOutMd = absOut.replace(/\.json$/i, "") + ".md";

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderQuestions() {
  return sheet.questions
    .map((q, idx) => {
      const id = esc(q.id || "q" + (idx + 1));
      const type = q.type === "multi" || q.type === "text" ? q.type : "single";
      const req = q.required ? '<span class="req">*</span>' : '<span class="opt">（可选）</span>';
      const options = Array.isArray(q.options) ? q.options : [];
      let body = "";
      if (type === "text") {
        body = '<textarea name="' + id + '" data-qid="' + id + '" data-type="text" rows="3" placeholder="请填写"></textarea>';
      } else {
        const inputType = type === "multi" ? "checkbox" : "radio";
        const name = "q_" + id;
        body =
          '<div class="options">' +
          options
            .map((opt, i) => {
              const oid = id + "_" + i;
              return (
                '<label class="option" for="' + oid + '"><input type="' + inputType + '" id="' + oid +
                '" name="' + esc(name) + '" data-qid="' + id + '" data-type="' + type + '" value="' + esc(opt) +
                '"><span>' + esc(opt) + "</span></label>"
              );
            })
            .join("") +
          (q.allowOther
            ? '<label class="option" for="' + id + '_other_on"><input type="' + inputType + '" id="' + id +
              '_other_on" name="' + esc(name) + '" data-qid="' + id + '" data-type="' + type + '" data-other="1" value="__other__"><span>其他：</span></label>' +
              '<input class="other-input" id="' + id + '_other_text" data-other-text="' + id + '" placeholder="请填写其他内容">'
            : "") +
          "</div>";
      }
      return (
        '<section class="question" data-q="' + id + '" data-qtype="' + type + '">' +
        '<div class="q-title">' + (idx + 1) + ". " + esc(q.title || q.id || "") + " " + req + "</div>" +
        body +
        "</section>"
      );
    })
    .join("\n");
}

const summaryHtml = (Array.isArray(sheet.summary) ? sheet.summary : [sheet.summary].filter(Boolean))
  .map((line) => "<li>" + esc(line) + "</li>")
  .join("");

const PAGE_HTML = [
  "<!doctype html>",
  '<html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  "<title>" + esc(sheet.title || sheet.id || "确认单") + "</title>",
  "<style>",
  ":root{color-scheme:light dark}*{box-sizing:border-box}",
  "body{margin:0;background:#f4f5f7;color:#1f2328;font:15px/1.6 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif}",
  "main{max-width:820px;margin:0 auto;padding:24px 16px 64px}",
  "h1{font-size:22px;margin:8px 0 4px}.meta{color:#57606a;font-size:13px;margin-bottom:16px}",
  ".card{background:#fff;border:1px solid #d0d7de;border-radius:10px;padding:16px 18px;margin-bottom:16px}",
  ".card h2{font-size:15px;margin:0 0 8px}ul.summary{margin:0;padding-left:20px}ul.summary li{margin:4px 0;white-space:pre-wrap}",
  ".question{padding:14px 0;border-top:1px solid #e6e8eb}.question:first-child{border-top:0}",
  ".q-title{font-weight:600;margin-bottom:8px}.req{color:#cf222e}.opt{color:#6e7781;font-weight:400;font-size:13px}",
  ".options{display:flex;flex-direction:column;gap:6px}",
  ".option{display:flex;align-items:flex-start;gap:8px;padding:6px 8px;border:1px solid #d0d7de;border-radius:8px;cursor:pointer}",
  ".option:hover{background:#f6f8fa}.option input{margin-top:4px}",
  ".other-input{margin-top:6px;width:100%;padding:6px 8px;border:1px solid #d0d7de;border-radius:6px;font:inherit}",
  "textarea{width:100%;padding:8px;border:1px solid #d0d7de;border-radius:8px;font:inherit;resize:vertical}",
  "button{background:#0969da;color:#fff;border:0;border-radius:8px;padding:10px 20px;font-size:15px;cursor:pointer}",
  "button:hover{background:#0550ae}button:disabled{opacity:.6;cursor:default}",
  ".bar{display:flex;align-items:center;gap:12px;margin-top:16px}.hint{color:#57606a;font-size:13px}",
  "#msg{margin-top:12px;font-weight:600}#msg.ok{color:#1a7f37}#msg.err{color:#cf222e}",
  "@media (prefers-color-scheme:dark){body{background:#0d1117;color:#e6edf3}.card{background:#161b22;border-color:#30363d}.option{border-color:#30363d}.option:hover{background:#21262d}textarea,.other-input{background:#0d1117;color:#e6edf3;border-color:#30363d}.meta,.hint,.opt{color:#8b949e}}",
  "</style></head><body><main>",
  "<h1>" + esc(sheet.title || "确认单") + "</h1>",
  '<div class="meta">编号：' + esc(sheet.id || "-") + " · 请逐题选择（可选择「其他」自行填写），完成后点击提交；提交后结果会直接写入仓库分析单。</div>",
  summaryHtml ? '<div class="card"><h2>分析摘要</h2><ul class="summary">' + summaryHtml + "</ul></div>" : "",
  '<form id="form" novalidate><div class="card"><h2>请确认以下问题</h2>',
  renderQuestions(),
  "</div>",
  '<div class="card"><h2>补充说明（可选）</h2><textarea id="extra" rows="3" placeholder="还有其他想法或修正，请写在这里"></textarea></div>',
  '<div class="bar"><button type="submit" id="submitBtn">提交确认</button><span class="hint">提交后本页结果会写入 answers.json 并通知编排代理继续。</span></div>',
  '<div id="msg"></div>',
  "</form></main>",
  "<script>",
  "(function(){",
  "var form=document.getElementById('form');var msg=document.getElementById('msg');var btn=document.getElementById('submitBtn');",
  "form.addEventListener('submit',function(ev){",
  "ev.preventDefault();msg.className='';msg.textContent='';",
  "var qs=document.querySelectorAll('section.question');var answers={};var missing=[];",
  "qs.forEach(function(sec){",
  "var qid=sec.getAttribute('data-q');var qtype=sec.getAttribute('data-qtype');var label=sec.querySelector('.q-title').textContent.trim();",
  "if(qtype==='text'){var ta=sec.querySelector('textarea');var tv=(ta&&ta.value||'').trim();answers[qid]=tv;if(sec.querySelector('.req')&&!tv)missing.push(label);return;}",
  "var checked=Array.prototype.slice.call(sec.querySelectorAll('input[data-qid=\"'+qid+'\"]:checked'));",
  "var vals=[];var needOther=false;",
  "checked.forEach(function(inp){if(inp.getAttribute('data-other')==='1'){needOther=true;}else{vals.push(inp.value);}});",
  "if(needOther){var oi=sec.querySelector('[data-other-text=\"'+qid+'\"]');var ot=(oi&&oi.value||'').trim();if(!ot){missing.push(label+'（其他需填写内容）');}else if(qtype==='multi'){vals.push('其他：'+ot);}else{vals=['其他：'+ot];}}",
  "answers[qid]=qtype==='multi'?vals:vals.join('');",
  "if(sec.querySelector('.req')&&((qtype==='multi'&&vals.length===0)||(qtype==='single'&&!answers[qid].trim()))){missing.push(label);}",
  "});",
  "if(missing.length){msg.className='err';msg.textContent='请先完成：'+missing.join('；');return;}",
  "btn.disabled=true;",
  "fetch('/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({answers:answers,extra:(document.getElementById('extra').value||'').trim()})})",
  ".then(function(r){if(!r.ok){throw new Error('HTTP '+r.status);}return r.json();})",
  ".then(function(){msg.className='ok';msg.textContent='已提交，结果已写入 answers.json；可以关闭本页并回复编排代理继续。';form.querySelectorAll('input,textarea,button').forEach(function(el){el.disabled=true;});})",
  ".catch(function(e){btn.disabled=false;msg.className='err';msg.textContent='提交失败：'+e.message+'，请重试或直接告知编排代理。';});",
  "});",
  "})();",
  "</script></body></html>",
].join("\n");

function toMarkdown(record) {
  const lines = [
    "# " + (record.title || "确认单") + " — 用户确认结果",
    "",
    "- 确认单编号：" + (record.sheetId || "-"),
    "- 提交时间：" + record.submittedAt,
    "",
    "## 回答",
    "",
  ];
  for (const q of sheet.questions) {
    const id = q.id;
    const val = record.answers ? record.answers[id] : undefined;
    const shown = Array.isArray(val) ? (val.length ? val.join("；") : "（未选）") : val ? String(val) : "（未填）";
    lines.push("- **" + (q.title || id) + "**：" + shown);
  }
  lines.push("", "## 补充说明", "", record.extra ? record.extra : "（无）", "");
  return lines.join("\n");
}

let server;
let answered = false;

server = http.createServer((req, res) => {
  const url = req.url || "/";
  if (req.method === "GET" && (url === "/" || url.startsWith("/?"))) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(PAGE_HTML);
    return;
  }
  if (req.method === "POST" && url === "/submit") {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(raw || "{}");
        const record = {
          sheetId: sheet.id || null,
          title: sheet.title || null,
          submittedAt: new Date().toISOString(),
          answers: body.answers && typeof body.answers === "object" ? body.answers : {},
          extra: typeof body.extra === "string" ? body.extra : "",
        };
        mkdirSync(path.dirname(absOut), { recursive: true });
        writeFileSync(absOut, JSON.stringify(record, null, 2) + "\n", "utf8");
        writeFileSync(absOutMd, toMarkdown(record) + "\n", "utf8");
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true }));
        answered = true;
        console.log("收到用户提交，答案已写入：");
        console.log("  " + absOut);
        console.log("  " + absOutMd);
        if (!stay) {
          setTimeout(() => {
            server.close(() => process.exit(0));
          }, 300);
        }
      } catch (err) {
        res.writeHead(400, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: false, error: String(err) }));
      }
    });
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not Found");
});

function listen(p, attempt) {
  server.once("error", (err) => {
    if (err && err.code === "EADDRINUSE" && !portExplicit && attempt < 10) {
      listen(p + 1, attempt + 1);
      return;
    }
    console.error("启动确认单服务失败:", err && err.message ? err.message : err);
    process.exit(1);
  });
  server.listen(p, "127.0.0.1", () => {
    console.log("确认单已启动，请在浏览器打开：http://127.0.0.1:" + p);
    console.log("答案将写入：" + absOut);
    console.log("等待用户提交...（提交后自动退出；加 --stay 可保持服务；Ctrl+C 取消）");
  });
}
listen(port, 0);

process.on("SIGINT", () => {
  if (!answered) console.log("\n已取消，未写入答案。");
  process.exit(0);
});
