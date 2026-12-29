#!/usr/bin/env node
// 确认单本地小服务（零依赖）：
//   node .opencode/tools/confirm-sheet.mjs <sheet.json> [--port 4322] [--out <answers.json>] [--stay]
// 读取确认单 JSON，渲染为本地网页（选择题 + 选项说明 + 其他自填 + 补充说明），
// 用户提交后把答案写入 answers.json / answers.md（默认与 sheet.json 同目录）并自动退出。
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
      '{ "id": "FEAT-002", "title": "需求确认单",',
      '  "summary": ["需求复述：...", "现状：...", "影响面：...", "根因：..."],',
      '  "questions": [',
      '    { "id": "q1", "title": "选择哪种实现方式？", "description": "题目补充说明（可选）", "type": "single", "required": true,',
      '      "options": [',
      '        { "label": "受控浏览器会话（推荐）", "description": "为什么推荐这种做法", "recommended": true },',
      '        { "label": "协议直连", "description": "备选方案说明" },',
      '        "也可以直接写纯字符串选项"',
      "      ],",
      '      "allowOther": true },',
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

// 归一化题目与选项
const questions = sheet.questions.map((q, idx) => {
  const type = q.type === "multi" || q.type === "text" ? q.type : "single";
  const rawOptions = Array.isArray(q.options) ? q.options : [];
  const options = rawOptions.map((o) =>
    typeof o === "string"
      ? { label: o, description: "", recommended: false }
      : { label: String(o.label ?? ""), description: String(o.description ?? ""), recommended: Boolean(o.recommended) },
  );
  return {
    id: String(q.id || "q" + (idx + 1)),
    index: idx + 1,
    title: String(q.title || q.id || ""),
    description: String(q.description || ""),
    type,
    required: Boolean(q.required),
    allowOther: q.allowOther !== false && type !== "text" ? true : false,
    otherLabel: typeof q.allowOther === "string" ? q.allowOther : "其他（请填写）",
    options,
  };
});

const absSheet = path.resolve(sheetPath);
const absOut = outPath ? path.resolve(outPath) : path.join(path.dirname(absSheet), "answers.json");
const absOutMd = absOut.replace(/\.json$/i, "") + ".md";

function esc(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function letter(i) {
  return String.fromCharCode(65 + (i % 26));
}

function renderQuestions() {
  return questions
    .map((q) => {
      const id = esc(q.id);
      const req = q.required ? '<span class="badge-req">必答</span>' : '<span class="badge-opt">可选</span>';
      let body = "";
      if (q.type === "text") {
        body =
          '<textarea class="text-answer" data-qid="' + id + '" data-type="text" rows="3" placeholder="请填写"></textarea>';
      } else {
        const inputType = q.type === "multi" ? "checkbox" : "radio";
        const name = "q_" + id;
        const optionCards = q.options
          .map((opt, i) => {
            const oid = id + "_" + i;
            return (
              '<label class="option-card" for="' + oid + '">' +
              '<input type="' + inputType + '" id="' + oid + '" name="' + esc(name) + '" data-qid="' + id + '" data-type="' + q.type + '" value="' + esc(opt.label) + '">' +
              '<span class="opt-letter">' + letter(i) + "</span>" +
              '<span class="opt-main"><span class="opt-label">' + esc(opt.label) +
              (opt.recommended ? ' <span class="pill-rec">推荐</span>' : "") + "</span>" +
              (opt.description ? '<span class="opt-desc">' + esc(opt.description) + "</span>" : "") +
              "</span></label>"
            );
          })
          .join("\n");
        const other =
          '<div class="other-block"><label class="other-title" for="' + id + '_other_text">' + esc(q.otherLabel) + "</label>" +
          '<textarea class="other-input" id="' + id + '_other_text" data-other-text="' + id + '" data-qid="' + id + '" data-type="' + q.type + '" rows="2" placeholder="如果以上选项都不合适，直接在这里写你的答案或补充说明"></textarea></div>';
        body = '<div class="options">' + optionCards + "</div>" + other;
      }
      return (
        '<section class="question-card" data-q="' + id + '" data-qtype="' + q.type + '" data-required="' + (q.required ? "1" : "0") + '">' +
        '<div class="q-head"><span class="q-num">' + String(q.index).padStart(2, "0") + "</span>" +
        '<h3 class="q-title">' + esc(q.title) + "</h3>" + req + "</div>" +
        (q.description ? '<p class="q-desc">' + esc(q.description) + "</p>" : "") +
        body +
        "</section>"
      );
    })
    .join("\n");
}

const summaryLines = Array.isArray(sheet.summary) ? sheet.summary : [sheet.summary].filter(Boolean);
const summaryHtml = summaryLines.map((line) => "<li>" + esc(line) + "</li>").join("");

const PAGE_HTML = [
  "<!doctype html>",
  '<html lang="zh-CN"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  "<title>" + esc(sheet.title || sheet.id || "确认单") + "</title>",
  "<style>",
  ":root{--bg:#f6f5f0;--card:#fff;--line:#d9d7cc;--ink:#1f2a24;--muted:#5c6b63;--brand:#2e5c4e;--brand-ink:#fff;--soft:#eef3ef;--badge:#eceae2;--req:#b4473a}",
  "*{box-sizing:border-box}",
  "html,body{margin:0;padding:0}body{background:var(--bg);color:var(--ink);font:15px/1.65 system-ui,-apple-system,'Segoe UI','Microsoft YaHei',sans-serif;padding-bottom:92px}",
  ".wrap{max-width:900px;margin:0 auto;padding:20px 18px 40px}",
  ".brand{font-size:12px;letter-spacing:.12em;color:var(--brand);font-weight:700}",
  ".top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap}",
  "h1{font-size:26px;line-height:1.3;margin:4px 0 6px}",
  ".hint{color:var(--muted);font-size:13.5px;margin:0 0 18px;max-width:760px}",
  ".progress-box{min-width:170px;text-align:right;font-size:13px;color:var(--muted)}",
  ".progress-track{height:6px;background:#e3e1d7;border-radius:99px;overflow:hidden;margin-top:6px}",
  ".progress-fill{height:100%;width:0;background:var(--brand);border-radius:99px;transition:width .16s ease}",
  ".summary{background:var(--soft);border:1px solid #d5e0d8;border-radius:10px;padding:12px 16px;margin:0 0 20px}",
  ".summary h2{font-size:13px;margin:0 0 6px;color:var(--brand)}",
  ".summary ul{margin:0;padding-left:18px;font-size:13.5px}.summary li{margin:3px 0;white-space:pre-wrap}",
  ".sec-title{font-size:15px;margin:6px 0 10px;color:var(--brand)}",
  ".question-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 16px 14px;margin:0 0 14px}",
  ".q-head{display:flex;align-items:flex-start;gap:10px;margin-bottom:6px}",
  ".q-num{flex:0 0 auto;font-size:12px;font-weight:700;color:var(--brand);background:var(--badge);border-radius:6px;padding:2px 7px;margin-top:2px}",
  ".q-title{flex:1;font-size:16.5px;line-height:1.45;margin:0}",
  ".badge-req{flex:0 0 auto;font-size:11.5px;color:var(--req);border:1px solid #e3b2aa;background:#fbf1ef;border-radius:99px;padding:1px 8px;margin-top:3px}",
  ".badge-opt{flex:0 0 auto;font-size:11.5px;color:var(--muted);border:1px solid var(--line);border-radius:99px;padding:1px 8px;margin-top:3px}",
  ".q-desc{color:var(--muted);font-size:13.5px;margin:0 0 10px 40px}",
  ".options{display:flex;flex-direction:column;gap:8px}",
  ".option-card{position:relative;display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:10px;padding:11px 13px;cursor:pointer;background:#fff;transition:border-color .12s,box-shadow .12s,background .12s}",
  ".option-card:hover{border-color:#9fb5a8}",
  ".option-card input{position:absolute;opacity:0;pointer-events:none}",
  ".option-card .opt-letter{flex:0 0 auto;width:24px;height:24px;border-radius:99px;border:1px solid #c9c6b9;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:var(--muted);margin-top:1px}",
  ".opt-main{display:flex;flex-direction:column;gap:3px;min-width:0}",
  ".opt-label{font-weight:600;font-size:14.5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}",
  ".opt-desc{color:var(--muted);font-size:13.5px;line-height:1.6}",
  ".pill-rec{font-size:11px;font-weight:600;color:var(--brand);background:var(--soft);border:1px solid #c7d8cd;border-radius:99px;padding:0 7px}",
  ".option-card.sel{border-color:var(--brand);background:#f1f6f2;box-shadow:0 0 0 1px var(--brand) inset}",
  ".option-card.sel .opt-letter{background:var(--brand);border-color:var(--brand);color:#fff}",
  ".other-block{margin-top:10px}",
  ".other-title{display:block;font-size:13px;color:var(--muted);margin-bottom:5px}",
  "textarea{width:100%;padding:9px 11px;border:1px solid var(--line);border-radius:9px;font:inherit;color:inherit;background:#fff;resize:vertical}",
  "textarea:focus{outline:2px solid #a9c4b4;outline-offset:1px;border-color:var(--brand)}",
  ".extra-card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-top:4px}",
  ".extra-card h3{margin:0 0 8px;font-size:15px}",
  ".footer{position:fixed;left:0;right:0;bottom:0;background:rgba(246,245,240,.96);border-top:1px solid var(--line);backdrop-filter:blur(4px)}",
  ".footer-in{max-width:900px;margin:0 auto;padding:12px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
  ".footer .tip{font-size:12.5px;color:var(--muted)}",
  ".btns{display:flex;gap:10px;align-items:center}",
  "button{font:inherit;cursor:pointer;border-radius:9px;padding:9px 16px}",
  ".btn-ghost{background:#fff;border:1px solid var(--line);color:var(--ink)}.btn-ghost:hover{background:#f1efe7}",
  ".btn-primary{background:var(--brand);border:1px solid var(--brand);color:var(--brand-ink);font-weight:600;padding:9px 22px}",
  ".btn-primary:hover{filter:brightness(1.06)}button:disabled{opacity:.55;cursor:default}",
  ".err{color:var(--req);font-size:13px;margin:10px 0 0;font-weight:600}",
  ".done{background:var(--soft);border:1px solid #c7d8cd;border-radius:12px;padding:14px 16px;margin-top:12px;color:var(--brand);font-weight:600}",
  "@media (max-width:600px){h1{font-size:21px}.q-desc{margin-left:0}.progress-box{text-align:left;min-width:140px}}",
  "</style></head><body><div class=\"wrap\">",
  '<div class="top"><div><div class="brand">交付确认 · ' + esc(sheet.id || "") + "</div>",
  "<h1>" + esc(sheet.title || "确认单") + "</h1></div>",
  '<div class="progress-box"><span id="progressText">0 / ' + questions.length + ' 题已答</span><div class="progress-track"><div class="progress-fill" id="progressFill"></div></div></div></div>',
  '<p class="hint">请逐题选择（选项都不合适时直接在「其他（请填写）」里写自定义答案）；全部选完后点击右下角「提交确认」或按 Ctrl+Enter 提交。结果会自动写入仓库 answers.json 并回传给编排代理。</p>',
  summaryHtml ? '<div class="summary"><h2>分析摘要</h2><ul>' + summaryHtml + "</ul></div>" : "",
  '<form id="form" novalidate>',
  '<div class="sec-title">一、需要你确认的问题</div>',
  renderQuestions(),
  '<div class="extra-card"><h3>补充说明（可选）</h3><textarea id="extra" rows="3" placeholder="还有其他想法、范围调整或修正，请写在这里"></textarea></div>',
  '<div id="msg" class="err" role="alert"></div>',
  "</form>",
  "</div>",
  '<div class="footer"><div class="footer-in"><span class="tip">全部选完后一次提交；按 Ctrl+Enter 也可提交。草稿会自动保存在本机浏览器。</span>',
  '<div class="btns"><button type="button" class="btn-ghost" id="clearBtn">清空本地草稿</button><button type="submit" form="form" class="btn-primary" id="submitBtn">提交确认</button></div></div></div>',
  "<script>",
  "(function(){",
  "var TOTAL=" + questions.length + ";",
  "var SHEET_ID=" + JSON.stringify(String(sheet.id || "sheet")) + ";",
  "var DRAFT_KEY='confirm-sheet-draft:'+SHEET_ID+':'+location.host;",
  "var form=document.getElementById('form');var msg=document.getElementById('msg');var btn=document.getElementById('submitBtn');var clearBtn=document.getElementById('clearBtn');",
  "var progressText=document.getElementById('progressText');var progressFill=document.getElementById('progressFill');",
  "var sections=Array.prototype.slice.call(document.querySelectorAll('section.question-card'));",
  "function qState(sec){",
  "var qid=sec.getAttribute('data-q');var qtype=sec.getAttribute('data-qtype');",
  "if(qtype==='text'){var ta=sec.querySelector('textarea');var v=(ta&&ta.value||'').trim();var oi=sec.querySelector('[data-other-text]');var ov=oi?oi.value.trim():'';return {answered:!!(v||ov),value:v||ov,other:''};}",
  "var checked=Array.prototype.slice.call(sec.querySelectorAll('input[data-qid=\"'+qid+'\"]:checked')).map(function(i){return i.value;});",
  "var oi=sec.querySelector('[data-other-text]');var ov=oi?oi.value.trim():'';",
  "return {answered:checked.length>0||!!ov,value:(qtype==='multi'?checked.join('、'):(checked[0]||''))+(ov?(checked.length?'；':'')+'其他：'+ov:''),other:ov};",
  "}",
  "function updateProgress(){var n=0;sections.forEach(function(s){if(qState(s).answered)n++;});progressText.textContent=n+' / '+TOTAL+' 题已答';progressFill.style.width=(TOTAL?Math.round(n*100/TOTAL):0)+'%';}",
  "function saveDraft(){try{var d={answers:{},extra:document.getElementById('extra').value||''};sections.forEach(function(s){var qid=s.getAttribute('data-q');var qtype=s.getAttribute('data-qtype');if(qtype==='text'){var ta=s.querySelector('textarea');d.answers[qid]={text:ta?ta.value:''};}else{var ck=Array.prototype.slice.call(s.querySelectorAll('input[data-qid=\"'+qid+'\"]:checked')).map(function(i){return i.value;});var oi=s.querySelector('[data-other-text]');d.answers[qid]={checked:ck,other:oi?oi.value:''};}});localStorage.setItem(DRAFT_KEY,JSON.stringify(d));}catch(e){}}",
  "function loadDraft(){try{var raw=localStorage.getItem(DRAFT_KEY);if(!raw)return;var d=JSON.parse(raw);if(!d||!d.answers)return;sections.forEach(function(s){var qid=s.getAttribute('data-q');var qtype=s.getAttribute('data-qtype');var a=d.answers[qid];if(!a)return;if(qtype==='text'){var ta=s.querySelector('textarea');if(ta&&a.text)ta.value=a.text;}else{(a.checked||[]).forEach(function(v){var inp=Array.prototype.slice.call(s.querySelectorAll('input[data-qid=\"'+qid+'\"]')).filter(function(i){return i.value===v;})[0];if(inp){inp.checked=true;markSel(inp);}});var oi=s.querySelector('[data-other-text]');if(oi&&a.other)oi.value=a.other;}});var ex=document.getElementById('extra');if(ex&&d.extra)ex.value=d.extra;}catch(e){}}",
  "function markSel(inp){var card=inp.closest('.option-card');if(!card)return;if(inp.type==='radio'){Array.prototype.slice.call(card.parentNode.querySelectorAll('.option-card')).forEach(function(c){c.classList.remove('sel');});card.classList.add('sel');}else{card.classList.toggle('sel',inp.checked);}}",
  "form.addEventListener('change',function(ev){var t=ev.target;if(t&&t.matches('input[data-qid]')){markSel(t);}updateProgress();saveDraft();});",
  "form.addEventListener('input',function(ev){var t=ev.target;if(t&&t.matches('textarea')){updateProgress();saveDraft();}});",
  "document.addEventListener('keydown',function(ev){if((ev.ctrlKey||ev.metaKey)&&ev.key==='Enter'){ev.preventDefault();if(!btn.disabled){form.requestSubmit?form.requestSubmit():form.dispatchEvent(new Event('submit',{cancelable:true}));}}});",
  "clearBtn.addEventListener('click',function(){try{localStorage.removeItem(DRAFT_KEY);}catch(e){}form.reset();sections.forEach(function(s){Array.prototype.slice.call(s.querySelectorAll('input[data-qid]')).forEach(function(i){i.checked=false;});var c=s.querySelector('.option-card.sel');Array.prototype.slice.call(s.querySelectorAll('.option-card')).forEach(function(c){c.classList.remove('sel');});});updateProgress();msg.textContent='';});",
  "form.addEventListener('submit',function(ev){",
  "ev.preventDefault();msg.textContent='';",
  "var missing=[];var answers={};",
  "sections.forEach(function(sec){",
  "var qid=sec.getAttribute('data-q');var qtype=sec.getAttribute('data-qtype');var required=sec.getAttribute('data-required')==='1';var st=qState(sec);var label=sec.querySelector('.q-title')?sec.querySelector('.q-title').textContent.trim():qid;",
  "if(qtype==='text'){answers[qid]=st.value;if(required&&!st.answered)missing.push(label);return;}",
  "var ck=Array.prototype.slice.call(sec.querySelectorAll('input[data-qid=\"'+qid+'\"]:checked')).map(function(i){return i.value;});",
  "var oi=sec.querySelector('[data-other-text]');var ov=oi?oi.value.trim():'';",
  "if(qtype==='multi'){var arr=ck.slice();if(ov)arr.push('其他：'+ov);answers[qid]=arr;if(required&&arr.length===0)missing.push(label);}",
  "else{var val=ov?('其他：'+ov):(ck[0]||'');answers[qid]=val;if(required&&!val)missing.push(label);}",
  "});",
  "if(missing.length){msg.textContent='请先完成必答题：'+missing.join('；');var first=sections.filter(function(s){var qid=s.getAttribute('data-q');var st=qState(s);return s.getAttribute('data-required')==='1'&&!st.answered;})[0];if(first&&first.scrollIntoView)first.scrollIntoView({behavior:'smooth',block:'center'});return;}",
  "btn.disabled=true;",
  "fetch('/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({answers:answers,extra:(document.getElementById('extra').value||'').trim()})})",
  ".then(function(r){if(!r.ok){throw new Error('HTTP '+r.status);}return r.json();})",
  ".then(function(){try{localStorage.removeItem(DRAFT_KEY);}catch(e){}msg.className='done';msg.textContent='已提交，结果已写入 answers.json；可以关闭本页并回复编排代理继续。';form.querySelectorAll('input,textarea,button').forEach(function(el){el.disabled=true;});clearBtn.disabled=true;})",
  ".catch(function(e){btn.disabled=false;msg.className='err';msg.textContent='提交失败：'+e.message+'，请重试或直接告知编排代理。';});",
  "});",
  "loadDraft();sections.forEach(function(s){Array.prototype.slice.call(s.querySelectorAll('input[data-qid]:checked')).forEach(markSel);});updateProgress();",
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
  for (const q of questions) {
    const val = record.answers ? record.answers[q.id] : undefined;
    const shown = Array.isArray(val) ? (val.length ? val.join("；") : "（未选）") : val ? String(val) : "（未填）";
    lines.push("- **" + q.title + "**：" + shown);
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
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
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
