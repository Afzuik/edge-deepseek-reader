// Execute the actual injected script and service worker together in an isolated
// Chromium profile. Only the browser bindings, storage and API responses are fakes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { pathToFileURL } = require("node:url");
const { execFileSync } = require("node:child_process");

async function exerciseReader() {
  const expect = (ok, message) => { if (!ok) throw new Error(message); };
  const doc = document.querySelector("iframe").contentDocument;
  doc.body.innerHTML = `<main id="contentContainer">
    <ul><li id="sample"><font _mstmutation="1">Programs written in a high-level language are easier to read, write, and learn. For example, in C++ you can write in one line. In assembly language, this would take 4 to 6 different instructions.</font><code>a = b * 2 + 5;</code></li></ul>
    <p id="link"><span>Read the <a id="ref" href="#more"><strong>next lesson</strong></a>.</span></p>
    <p id="code">Example: <code>v&lt;T&gt;</code> is valid.</p>
    <p id="gaps"><font _msthash="7">Use decimal (like ) or hex (like ).</font><code>97</code><code>0x61</code></p>
    <p id="fails">This paragraph should fail twice.</p>
    <p>中文原文</p>
    <p><code>doNotSend()</code></p><pre><code>doNotSend()</code></pre>
    <p translate="no">doNotSend</p>
    <ul><li id="parent">Outer text<ul><li>Inner text</li></ul></li></ul>
    <p id="literal">Unsafe markup</p>
  </main>`;
  const body = doc.querySelector("main");
  const original = body.innerHTML;
  const link = doc.getElementById("ref");
  const button = (name) => document.querySelector('[data-action="' + name + '"]');
  const calls = [];
  const answers = [
    "高级语言编写的程序更容易读写和学习。例如，在 C++ 中，一行就能写出 {{CODE_1}}，而汇编语言需要 4 至 6 条指令。",
    "{{OPEN_0}}阅读{{OPEN_1}}{{OPEN_2}}下一课{{CLOSE_2}}{{CLOSE_1}}。{{CLOSE_0}}",
    "示例：{{CODE_0}} 是有效的。",
    "可用十进制（例如 {{CODE_1}}）或十六进制（例如 {{CODE_2}}）。",
    null, "中文原文", "外层", "内层", "安全展示 <img src=x>"
  ];
  window.fetch = async (_, options) => {
    const { blocks } = JSON.parse(JSON.parse(options.body).messages[1].content);
    calls.push(blocks);
    const translations = blocks.flatMap(({ id, text }) => {
      const index = Number(id.split("-")[1]);
      if (calls.length === 1) {
        if (index === 0) return [{ id, text }]; // model copied English
        if (index === 2) return [{ id, text: "丢失了代码" }];
        if (index === 3) return []; // missing id
      }
      return [{ id, text: answers[index] ?? text }];
    });
    return Response.json({ choices: [{ message: { content: JSON.stringify({ translations }) } }] });
  };
  button("translate").click();
  await window.task;
  const status = document.querySelector('[data-role="status"]').textContent;
  expect(calls.length === 2, status);
  const first = calls[0];
  expect(first.length === 9 && !JSON.stringify(first).includes("doNotSend"), "protected blocks");
  expect(first[0].text.includes("write {{CODE_1}} in one line"), first[0].text);
  expect(first[1].text.includes("next lesson"), "nested link missing");
  expect(first[3].text.includes("like {{CODE_1}}") && first[3].text.includes("like {{CODE_2}}"), "two gaps");
  expect(!JSON.stringify(first).includes("a = b"), "code sent to API");
  expect(calls[1].map(b => b.id).join() === "block-0,block-2,block-3,block-4", "retry subset");
  expect(status.includes("已翻译 7 段") && status.includes("1 段重试") && status.includes("1 段无需"), status);
  const sample = doc.querySelector("#sample");
  expect(sample.parentNode.children.length === 1 && sample.querySelectorAll("code").length === 2, "extra list item");
  expect(sample.querySelector(".ink-original").textContent.includes("write a = b * 2 + 5; in one line"), "original");
  expect(sample.querySelector(".ink-translation").textContent.includes("写出 a = b * 2 + 5;，而"), "translated");
  expect(doc.querySelector('#link .ink-translation a[href="#more"] strong').textContent === "下一课", "link");
  expect(doc.querySelectorAll("#ref").length === 1, "duplicate id");
  expect(!doc.querySelector("#literal img"), "HTML interpreted");
  expect(doc.querySelector("#fails").textContent === "This paragraph should fail twice.", "echo duplicated");
  expect(doc.querySelector("#parent").textContent.includes("外层") && doc.querySelector("#parent li").textContent.includes("内层"), "nested list");
  document.querySelector('[data-setting="bilingual"]').click();
  expect(!sample.textContent.includes("Programs") && sample.querySelectorAll("code").length === 1, "mode switch");
  button("restore").click();
  expect(body.innerHTML === original && doc.getElementById("ref") === link, "restore original nodes");
  expect(translationStatus({text:"Try {{CODE_0}} and {{CODE_1}}."}, "试试{{CODE_1}}和{{CODE_0}}。", "简体中文") === "retry", "order");
  expect(translationStatus({text:"Hello"}, "你好{{KEEP_3}}", "简体中文") === "retry", "unexpected token");
  expect(!parseTranslationResponse('{"translations":[{"id":"x","text":"a"},{"id":"x","text":"b"}]}').get("x"), "duplicate id");
  expect(!parseTranslationResponse("bad json").size, "malformed JSON");
  expect(translationStatus(first[0], "只需一行。{{CODE_1}}", "简体中文") === "retry", "orphan code");
  expect(translationStatus(first[0], "只需一行。{{CODE_1}}{{CODE_1}}", "简体中文") === "retry", "duplicate code");
  expect(translationStatus(first[0], "只需一行。{{CODE_1}} Programs written in a high-level language are easier to read and write and learn because it is easy.", "简体中文") === "retry", "partial echo");
  expect(translationStatus({text: "C++"}, "C++", "简体中文") === "unchanged", "language name");
  expect(translationStatus({text: "你好"}, "Welcome", "英语") === "ok", "English target");

  // Article lengths above the old limit, including a failed response in the middle.
  body.replaceChildren();
  for (let i = 0; i < 501; i++) {
    const p = doc.createElement("p");
    p.textContent = "Paragraph " + i;
    body.append(p);
  }
  let count = 0;
  window.fetch = async (_, options) => {
    count++;
    const { blocks } = JSON.parse(JSON.parse(options.body).messages[1].content);
    const translations = blocks.map(({id}) => ({id, text: "段落 " + id.split("-")[1]}));
    const content = count === 2 ? "{" : JSON.stringify({translations});
    return Response.json({ choices: [{ message: { content } }] });
  };
  button("translate").click();
  await window.task;
  expect(body.lastElementChild.textContent === "段落 500" && count === 18, "501 paragraphs and retry");
  button("restore").click();
  expect(body.lastElementChild.textContent === "Paragraph 500", "long article restore");

  body.innerHTML = `<h1>Level one</h1><h2>Level two</h2><h3>Level three</h3>
    <h4>Level four</h4><h5>Level five</h5><h6>Level six</h6>
    <p class="cpp-section cpp-topline">Source section</p>
    <div class="cpp-note cpp-lightgraybackground"><p class="cpp-note-title cpp-bottomline">Optional reading</p>
      <p>Keep <strong>bold terms</strong> and <code>a = 97;</code> readable.</p></div><hr>`;
  const style = selector => doc.defaultView.getComputedStyle(body.querySelector(selector));
  const headingSizes = ["h1", "h2", "h3", "h4", "h5", "h6"].map(tag => parseFloat(style(tag).fontSize));
  expect(headingSizes.every((size, index) => index === 0 || size < headingSizes[index - 1]), "heading hierarchy");
  expect(style("h2").borderBottomStyle === "solid", "second-level heading separator");
  expect(style(".cpp-section").fontWeight === "700" && style(".cpp-section").borderTopStyle === "solid", "source section heading");
  expect(style(".cpp-note").borderLeftWidth === "4px" && style(".cpp-note").backgroundColor !== "rgba(0, 0, 0, 0)", "source note box");
  expect(style(".cpp-note-title").borderBottomStyle === "solid", "note title separator");
  expect(style("strong").fontWeight === "700" && style("hr").height === "1px", "bold text and horizontal rule");
}

test("Edge reader translation and restoration", () => {
  const browser = process.env.EDGE_BIN || ({
    darwin: "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    win32: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
  })[process.platform] || "microsoft-edge";
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ink-test-"));
  const read = name => fs.readFileSync(path.join(__dirname, "..", "src", name), "utf8");
  try {
    const file = path.join(dir, "test.html");
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><iframe id="__rv_dataSource"></iframe><script>
      const listener = {addListener() {}};
      const chrome = {
        storage: {local: {get: async () => ({deepseekApiKey:"test"})}},
        action: {onClicked: listener},
        debugger: {onEvent: listener, onDetach: listener,
          sendCommand: async (_, method, params) => ({result: {value: eval(params.expression)}})}
      };
      ${read("background.js")}
      window.__INK_READER_CONFIG__ = {settings: {...DEFAULT_SETTINGS, bilingual:true}, css:""};
      window.__inkReaderBridge = raw => {
        const msg = JSON.parse(raw);
        if (msg.type === "translate") window.task = translateArticle(1, msg);
      };
      ${read("reader.js")}
      (${exerciseReader})().then(() => document.body.textContent="PASS",
        error => document.body.textContent="FAIL " + error.stack);
    </script>`);
    const result = execFileSync(browser, ["--headless=new", "--no-first-run", "--disable-sync",
      "--disable-background-networking", "--virtual-time-budget=5000", "--user-data-dir=" + dir, "--dump-dom", pathToFileURL(file).href],
      {encoding:"utf8", timeout:30000, stdio:["ignore","pipe","ignore"]});
    assert.match(result.slice(-500), /<body>PASS<\/body>/);
  } finally {
    fs.rmSync(dir, {recursive:true, force:true, maxRetries:3});
  }
});
