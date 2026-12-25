const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

if (manifest.manifest_version !== 3) throw new Error("仅支持 Manifest V3");
for (const file of [manifest.background.service_worker, "src/reader.js", "src/reader.css", "icons/icon-128.png"]) {
  if (!fs.existsSync(path.join(root, file))) throw new Error(`缺少文件：${file}`);
}

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const entry of ["manifest.json", "src", "icons"]) {
  fs.cpSync(path.join(root, entry), path.join(output, entry), { recursive: true });
}
console.log("扩展已构建到 dist/，可在 edge://extensions 中加载此目录。");
