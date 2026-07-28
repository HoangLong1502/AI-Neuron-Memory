# NeuroGraph

**AI Context Generator** — biến cả repo thành knowledge graph gọn để LLM / Cursor / Copilot hiểu kiến trúc **mà không cần đọc hết source**.

```bash
npx neurograph
```

Sau khi chạy:

1. Sinh thư mục **`.ai-context/`** (context cho AI)
2. Mở **bản đồ neuron 3D** trên trình duyệt (file ↔ file, nền đen / node xanh ngọc)

> Không phải file explorer. Là bản đồ ngữ nghĩa của phần mềm.

---

## Vấn đề & giải pháp

| Cách cũ | Với NeuroGraph |
|--------|----------------|
| Paste cả repo vào ChatGPT | Chỉ load `.ai-context/` |
| Model đoán kiến trúc | Đọc graph dependency / API / module |
| Tốn context window | Giảm token đáng kể (thường 80%+) |

---

## Cài đặt & chạy nhanh

**Yêu cầu:** Node.js ≥ 18

```bash
# Trong bất kỳ project nào
npx neurograph

# Chỉ sinh context, không mở UI
npx neurograph --no-ui

# Chỉ mở map 3D (dùng graph đã có)
npx neurograph map

# Kiểm tra detect stack
npx neurograph doctor
```

Hoặc clone repo này:

```bash
git clone https://github.com/neurograph-ai/neurograph.git
cd neurograph
npm install
npm run build
node bin/neurograph.js .
```

---

## Lệnh thường dùng

| Lệnh | Ý nghĩa |
|------|---------|
| `neurograph` | Scan → ghi `.ai-context/` → mở map 3D |
| `neurograph --no-ui` | Chỉ ghi context pack |
| `neurograph map` | Mở neuron map 3D (realtime watch mặc định) |
| `neurograph map --no-watch` | Map tĩnh, không watch file |
| `neurograph doctor` | Detect loại project |
| `neurograph export -f mermaid` | Export graph |

**Map 3D**

- Node = file (nhỏ, xanh ngọc, **tĩnh** sau khi layout)
- Dây = quan hệ thật (`A imports B`, …)
- Scroll = zoom · Kéo = xoay · Click node = focus
- Mặc định: http://127.0.0.1:4848/

---

## Output: `.ai-context/`

| File | Dùng để |
|------|---------|
| `README_AI.md` | Hướng dẫn cho LLM — đọc trước |
| `overview.md` | Tổng quan + ước lượng token |
| `architecture.md` | Layer, entry points |
| `business_modules.md` | Module nghiệp vụ |
| `file_summary.json` | Mục đích / deps từng file |
| `neuron_map.json` | Node + synapse file ↔ file |
| `neuron_map_3d.html` | Bản đồ 3D (backup) |
| `dependency_graph.json` | imports / calls |
| `api_graph.json` | HTTP endpoints |
| `database_graph.json` | Entity / quan hệ |
| `execution_graph.json` | Chuỗi runtime |
| `semantic_graph.json` | Graph đầy đủ gọn |
| `symbol_index.json` | Class / function / hook |
| `token_map.json` | Ước token + cross-ref |

Cache incremental: `.neurograph/cache.json`

---

## Dùng với Cursor / VS Code

### Cursor

1. Chạy `npx neurograph --no-ui` trong project.
2. Rule mẫu: `.cursor/rules/neurograph.mdc` (repo này đã có) — Agent ưu tiên `.ai-context/`.
3. Trong chat, gắn `@.ai-context/README_AI.md`, `@overview.md`, `@neuron_map.json` khi cần.

### VS Code (+ Copilot)

- **Terminal → Run Task → NeuroGraph: Generate AI Context**
- Kéo file trong `.ai-context/` vào Copilot Chat

Chi tiết: [docs/IDE_INTEGRATION.md](docs/IDE_INTEGRATION.md)

---

## Prompt gợi ý cho AI

```text
Bạn đang làm việc với codebase đã được NeuroGraph mô tả trong .ai-context/.
Ưu tiên các file đó thay vì đọc cả repository.
Bắt đầu bằng README_AI.md + overview.md + architecture.md.
Đi theo node ID trong dependency_graph.json / neuron_map.json.
Chỉ mở source thô khi viết patch cụ thể.
```

---

## Project nào được hỗ trợ?

Tự detect: React, Next.js, Vue, Angular, Node, Express, NestJS, Spring Boot, Python, Django, Flask, FastAPI, Go, Rust, C#, Laravel, …

Parser sâu nhất: **TypeScript / JavaScript** (Babel AST).  
Ngôn ngữ khác: parser cấu trúc (có thể mở rộng bằng plugin).

---

## Plugin

Thả file vào `.neurograph/plugins/`:

```js
export default {
  id: "my-analyzer",
  name: "My Analyzer",
  version: "1.0.0",
  register(api) {
    api.registerAnalyzer({
      id: "tag-legacy",
      afterAnalyze(analysis) {
        if (analysis.relativePath.includes("legacy")) {
          analysis.responsibilities.push("Legacy — prefer not to extend");
        }
        return analysis;
      },
    });
  },
};
```

Xem [docs/PLUGINS.md](docs/PLUGINS.md).

---

## API (programmatic)

```ts
import { BuildKnowledgeGraphUseCase } from "neurograph";

const { graph, contextFiles } = await new BuildKnowledgeGraphUseCase().execute({
  root: process.cwd(),
});

console.log(graph.stats.tokenReductionPct + "% token reduction");
```

---

## Phát triển

```bash
npm install
npm run build
npm test
npm run typecheck
npm run dev -- ./test/fixtures/mini-app --no-ui
```

Kiến trúc Clean Architecture: `domain` → `application` → `infrastructure` → `presentation`  
Xem [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## Tài liệu

| Doc | Nội dung |
|-----|----------|
| [docs/IDE_INTEGRATION.md](docs/IDE_INTEGRATION.md) | Cursor / VS Code |
| [docs/AI_CONTEXT.md](docs/AI_CONTEXT.md) | Cách LLM đọc pack |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Kiến trúc tool |
| [docs/PLUGINS.md](docs/PLUGINS.md) | Viết plugin |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Đóng góp |

---

## License

MIT — xem [LICENSE](LICENSE).
