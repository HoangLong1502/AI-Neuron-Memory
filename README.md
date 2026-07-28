<div align="center">

```
 ███╗   ██╗███████╗██╗   ██╗██████╗  ██████╗  ██████╗ ██████╗  █████╗ ██████╗ ██╗  ██╗
 ████╗  ██║██╔════╝██║   ██║██╔══██╗██╔═══██╗██╔════╝ ██╔══██╗██╔══██╗██╔══██╗██║  ██║
 ██╔██╗ ██║█████╗  ██║   ██║██████╔╝██║   ██║██║  ███╗██████╔╝███████║██████╔╝███████║
 ██║╚██╗██║██╔══╝  ██║   ██║██╔══██╗██║   ██║██║   ██║██╔══██╗██╔══██║██╔═══╝ ██╔══██║
 ██║ ╚████║███████╗╚██████╔╝██║  ██║╚██████╔╝╚██████╔╝██║  ██║██║  ██║██║     ██║  ██║
 ╚═╝  ╚═══╝╚══════╝ ╚═════╝ ╚═╝  ╚═╝ ╚═════╝  ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝     ╚═╝  ╚═╝
```

# NeuroGraph

### Biến cả codebase thành bộ não cho AI

**Không đọc hết source. Vẫn hiểu kiến trúc.**  
Context pack siêu gọn + bản đồ neuron **3D** realtime.

[![MIT](https://img.shields.io/badge/license-MIT-2dd4bf?style=for-the-badge)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D18-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![GitHub](https://img.shields.io/badge/GitHub-AI--Neuron--Memory-181717?style=for-the-badge&logo=github)](https://github.com/HoangLong1502/AI-Neuron-Memory)

<br/>

### ⚡ Một lệnh. Xong.

```bash
npx --yes github:HoangLong1502/AI-Neuron-Memory
```

Tự clone · tự install · tự build · tự scan · tự mở map 3D.  
Bạn chỉ việc chạy trong project của mình.

</div>

---

## Đây không phải file explorer

Đây là **AI Context Generator**.

NeuroGraph quét project → dựng knowledge graph ngữ nghĩa → ghi `.ai-context/` để Cursor / Copilot / Claude / GPT hiểu hệ thống với **ít token hơn rất nhiều**.

```
                    ✦  NEURAL FIELD  ✦
              ●─────────●─────────●
           ╱  │      ╱  │      ╱  │  ╲
        pages svc  hooks  api  repo  db
           ●────●────●────●────●────●
                ╲         │        ╱
                 Booking → Payment → Ticket
```

| Trước NeuroGraph | Sau NeuroGraph |
|:-----------------|:---------------|
| Paste cả repo vào chat | Load `.ai-context/` |
| Model đoán mò | Model đi theo graph |
| Context cháy tiền | Giảm **~80%+** token |
| “File nào liên quan?” | Neuron map: **A imports B** |

---

## 🚀 Bắt đầu trong 10 giây

Vào **bất kỳ** project (React, Nest, Django, Go, …):

```bash
npx --yes github:HoangLong1502/AI-Neuron-Memory
```

| Muốn làm gì | Lệnh |
|-------------|------|
| Full (context + map 3D) | `npx --yes github:HoangLong1502/AI-Neuron-Memory` |
| Chỉ sinh context | `npx --yes github:HoangLong1502/AI-Neuron-Memory -- --no-ui` |
| Chỉ mở map 3D | `npx --yes github:HoangLong1502/AI-Neuron-Memory -- map` |
| Detect stack | `npx --yes github:HoangLong1502/AI-Neuron-Memory -- doctor` |

Branch cụ thể (nếu chưa merge `main`):

```bash
npx --yes github:HoangLong1502/AI-Neuron-Memory#Fix-Run-NPX
```

> 💡 Sau này publish npm → mọi người chỉ cần `npx neurograph`.

---

## 🧠 Map 3D — nhìn codebase như mạng neuron

Mở trình duyệt tại **http://127.0.0.1:4848/**

- Nền đen · node xanh ngọc **siêu nhỏ** · dây cyan = import/call thật
- Node **tĩnh** sau layout (không nhảy loạn)
- **Scroll** = zoom · **Kéo** = xoay · **Click** = focus file
- Realtime: sửa code → graph cập nhật

Mỗi cạnh có ý nghĩa, ví dụ:

```text
BookingController.ts  ──imports──►  BookingService.ts
  { createBooking } — controller → business logic
```

---

## 📦 Output vàng: `.ai-context/`

Đưa folder này cho AI — **đừng** dump cả `src/`.

| Artifact | Vai trò |
|----------|---------|
| `README_AI.md` | Luật chơi cho LLM |
| `overview.md` | Identity + budget token |
| `architecture.md` | Layer & entry points |
| `business_modules.md` | Booking · Auth · Payment… |
| `neuron_map.json` | Não file ↔ file |
| `file_summary.json` | Purpose / deps / exports |
| `dependency_graph.json` | imports · calls · uses |
| `api_graph.json` | HTTP surface |
| `database_graph.json` | Entities |
| `execution_graph.json` | Runtime chains |
| `semantic_graph.json` | Full compact graph |
| `symbol_index.json` | Functions · classes · hooks |
| `token_map.json` | Cross-ref, zero spam |

Cache incremental: `.neurograph/` — lần sau chỉ rescan file đổi.

---

## 🎯 Cursor · VS Code · Copilot

1. Chạy 1 lệnh `npx` ở trên  
2. Copy `.cursor/rules/neurograph.mdc` vào project (Cursor)  
3. Trong chat gắn:

```text
@.ai-context/README_AI.md
@.ai-context/overview.md
@.ai-context/neuron_map.json
```

### Prompt copy-paste

```text
Bạn đang làm việc với codebase đã được NeuroGraph mô tả trong .ai-context/.
Ưu tiên các file đó thay vì đọc cả repository.
Bắt đầu bằng README_AI.md + overview.md + architecture.md.
Đi theo node ID trong dependency_graph.json / neuron_map.json.
Chỉ mở source thô khi viết patch cụ thể.
```

Chi tiết: [`docs/IDE_INTEGRATION.md`](docs/IDE_INTEGRATION.md)

---

## 🧩 Stack tự detect

`React` `Next.js` `Vue` `Angular` `Node` `Express` `NestJS`  
`Spring Boot` `Python` `Django` `Flask` `FastAPI`  
`Go` `Rust` `C#` `Laravel` …

- **TS/JS** → Babel AST  
- Ngôn ngữ khác → parser cấu trúc + **plugin system**

---

## 🔌 Plugin 30 giây

`.neurograph/plugins/my.mjs`:

```js
export default {
  id: "my-analyzer",
  name: "My Analyzer",
  version: "1.0.0",
  register(api) {
    api.registerAnalyzer({
      id: "tag-legacy",
      afterAnalyze(a) {
        if (a.relativePath.includes("legacy")) {
          a.responsibilities.push("Legacy — đừng mở rộng");
        }
        return a;
      },
    });
  },
};
```

→ [`docs/PLUGINS.md`](docs/PLUGINS.md)

---

## 🛠️ Dev local

```bash
git clone https://github.com/HoangLong1502/AI-Neuron-Memory.git
cd AI-Neuron-Memory
npm install && npm run build
npm test
node bin/neurograph.js .
```

Clean Architecture: `domain` → `application` → `infrastructure` → `presentation`

| Doc | |
|------|--|
| [Architecture](docs/ARCHITECTURE.md) | Bản đồ nội bộ |
| [AI Context](docs/AI_CONTEXT.md) | Cách LLM đọc pack |
| [IDE](docs/IDE_INTEGRATION.md) | Cursor / VS Code |
| [Contributing](CONTRIBUTING.md) | PR welcome |

---

<div align="center">

### Đừng dump cả repo vào model.

### Đưa cho nó một bộ não.

```bash
npx --yes github:HoangLong1502/AI-Neuron-Memory
```

**MIT** · Built for developers who ship with AI

⭐ Star repo nếu NeuroGraph cứu context window của bạn.

</div>
