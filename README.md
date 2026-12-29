# core

> 平台无关的设计系统内核：**seed → 一棵树 → 快照**。Web 的 CSS 只是它的一个出口。

[![license](https://img.shields.io/badge/license-MIT-black)](./LICENSE)
[![node](https://img.shields.io/badge/node-%3E%3D22.18-black)](./package.json)

`@ultime/core` 把少量可编辑的设计输入（seed）算成一棵 DTCG 形态的 token 树，再翻译成 CSS / JSON / DTCG。
内核本体只承载设计值与合同；组件、路由与配置界面由上层提供。3.3 起发行包内另带可选的官方 patterns **静态 CSS** 应用层，提供文字角色、官方字体栈、静态布局 / 面 / 内容和普通圆角；不引入就不生效。品牌通过 seed 输入，同一套机制可以生成不同风格。

> **导读**：先上手看[安装](#安装) → [快速开始](#快速开始)；查接口与 CLI 看 [USAGE](./USAGE.md)；改内核先读 [`DESIGN.md`](./DESIGN.md)。

## 能力与归属

| 负责 | 相邻能力 |
|---|---|
| 一份可复现的样式数据源 | 组件库与样式框架由上层提供 |
| seed 驱动的派生引擎与出口 | 配置器建立在 `@ultime/core/studio` 之上 |
| 只给档与生成参数 | 语义表、布局、断点、目标尺寸由上层提供 |
| 可入库、可 diff、可交换的快照 | 组件状态、交互行为与业务规则由上层提供 |

---

## 安装

```bash
pnpm add @ultime/core
```

Node.js >= 22.18。内核的 `.` / `./exporters` / `./tools` / `./seed` / `./motion` 出口是编译后的 JS，零第三方运行时依赖；
`./studio` 出口（配置器）依赖 `@ultime/studio`，`ultime-core` bin 依赖 `@ultime/cli`；不用配置器 / CLI 时不会进入你的产物。

所有出口 **ESM-only**：用 `import` / `import()` 消费，不提供 `require` 入口（CJS 脚本里写 `await import('@ultime/core')`，`require` 会抛 `ERR_PACKAGE_PATH_NOT_EXPORTED`）；类型来自编译声明文件，包体不含源码。

## 快速开始

```js
import { buildCore } from '@ultime/core'
import { treeToCss, treeToJson, treeToDtcg } from '@ultime/core/exporters'

const result = buildCore({ color: { chromaRatio: 0.9, primaryHue: 250 } })

result.tree        // 一棵树
result.contracts   // 合同：rows / total / failed / ids
result.counts      // token 计数

const css = treeToCss(result)
```

换品牌 / 调档只改 seed，然后重跑构建；不要手改快照。

光影用同一份引擎求解；seed 只给一个全局角度，静态快照只表达默认形态 `convex`：

```js
import { bakeLight, solveLight } from '@ultime/core'

bakeLight({ light: { angle: 45 } }) // 一个角度 → 整套光影原料
solveLight({ form: 'concave', depth: 3, mode: 'dark' })
```

`bakeLight` 在引擎层烘焙，内核只存角度与结果；`solveLight` 只收形态 / 深度 / 模式，不收尺寸、圆角或组件名；`flat` / `convex` / `concave` 在构建期取，不写入静态快照。

## 官方应用层 patterns

3.3 起，包内提供可选的静态 CSS 应用层。它消费 Core token 与少量已冻结的官方配方（含官方字体栈），不进入内核树、`tokens.*`、`kernel.json` 或语义表。

```css
@import "@ultime/core/tokens.css";
@import "@ultime/core/patterns/core.css";
@import "@ultime/core/patterns/layout.css";
```

六个显式出口为 `./patterns/{core,layout,surface,content,native-text,radius}.css`；按需引入，文件不互相 import。`core.css` 提供官方字体与布局变量，其它层以它为变量前置；`radius.css` 只用 Core token。完整用法见 [USAGE](./USAGE.md)。

## 文档

| 文件 | 回答什么 |
|---|---|
| 本页 | 安装、最小可跑、边界与版本 |
| [USAGE](./USAGE.md) | 完整用法：统一出口、定制、模型、Web 消费、CLI、产物与目录 |
| [DESIGN](./DESIGN.md) | 为什么这样设计 |
| [MIGRATION](./MIGRATION.md) | 跨版本迁移：2.0.x → 3.0（模型级重建）、1.0.x → 2.0、0.11.x → 1.0 |
| [CHECKS](./CHECKS.md) | 合同与机检 |

## 边界

1. **seed 是内核唯一输入**：换品牌 / 调档只改 seed，然后重跑构建；patterns 官方配方常量不参与内核派生。
2. **模型不带载体**：树里只存值、量纲与 `$type`；`px` / `rem` / `var()` / `color-mix` 的写法在出口。
3. **语义不在树里**：角色（enter / exit / press）、语义表（gap / type / border）、布局策略（断点 / 容器行为）、
   目标尺寸（44 / 28–32）归上层；官方语义表模板属工具层，不参与树的计数与合同。静态组合层 patterns 自 3.3 起是发行包的可选应用层，只消费 token，不回写模型。
4. **方向靠守卫**：`model` 不 import `build` / `exporters` / `tools` / `studio`，四个类别之间也互不 import；
   `scripts/check-model.ts` 机械拦截。
5. **可复现**：同 seed 同版本逐字节相同；manifest 不含时间戳与绝对路径。

新增内容前先问：它是值还是用法？依赖平台吗？能由参数派生吗？能机检吗？会不会出现第二份正文？

---

## 版本与兼容

- 3.4.0：seed 新增可选输入 `color.locks`（锁定主色填充 / 配对前景 / 主墨）与 `color.neutralTint`（中性轴 / 墨 / 线 / 面 / 阴影墨同源渗色）；CSS 出口按 `modes` 折叠单模式并可关减动效块；`@ultime/core/utils` 新增对比度导出面与 `sampleGradientContrast`；CLI 新增 `contrast`。缺省输入的值面不变。详见 [CHANGELOG.md](./CHANGELOG.md)。
- 3.3.0：发行包新增可选官方应用层 patterns（六个静态 CSS 显式出口）：文字角色、修饰角色、官方字体栈、静态布局 / 面 / 内容、原生文本映射与普通圆角；另新增 `solveAlphaInk` 等价 alpha 墨计算 helper（不产 token）。token 树、`schemaVersion` 与既有 JS 出口行为不变。详见 [CHANGELOG.md](./CHANGELOG.md)。
- 3.2.0：新增连续曲率 / 超椭圆两套 utils，收敛语义表职责；token 与旧函数行为不变。
- 3.1.0：颜色模型补缺——CAM16 运行时色相校正（轴 / 族按锚点 H 校正并复解 L* 或对比目标）、
  CIE L* 彩度包络统一轴 / 族 / tint、`kernel.json.color.audit`（summary / coverage / issues）与
  `ColorFormat` 的 `rgb` / `hsl`；默认色值重新基线化，槽位与 API 结构不变。迁移见 [MIGRATION.md](./MIGRATION.md)。
- 3.0.0：模型级重建——面阶改极点阶梯（画布 / 平台面两级，级比 1.125，面 = 合成读数 + 双载体）；
  新增色轴模型（五角色 10 档派生进 `color.axis`）；文字墨 / 线沿中性轴反解；色族矩阵按角色重造
  （配对前景 / 柔和两件套 / 族墨三档）。收口：对比度收敛为 WCAG-only（删除 APCA 与 `apca-w3` 依赖）；
  官方中性轴 / 面 / 墨不带 tint，偏色轴改由下游 `deriveNeutralAxis(tint)` 或 `color-mix` 派生；
  状态拆成材料 + 统一 alpha（3.5 / 6.5 / 9.5 / 12.5%）并提供按底选墨的 `deriveState`；
  `ColorValue` 以 OKLCH 为规范值，CSS / JSON / DTCG 同源编译。迁移见 [MIGRATION.md](./MIGRATION.md) 第一节。
- 2.0.0：破坏性升级。新增 `@ultime/core/motion` 出口（动效契约常量 + 纯函数，零 DOM / IO）；CSS 出口改为 `light-dark(浅, 深)` + `color-scheme`，删除 `-light` / `-dark` 值位与 `data-theme` 重指块；默认 seed 移除 `info` 语义色族，语义色收敛为 danger / warning / success。迁移见 [MIGRATION.md](./MIGRATION.md) 第二节。
- 1.0.2：包内脚本改用 `vp run` 入口，去掉对 pnpm 二进制的硬依赖；产物与运行时不变。
- 1.0.1：README 改为入口卡，完整用法下沉到 [USAGE.md](./USAGE.md)；树、产物与运行时不变。
- 包版本按 semver；`kernel.json` 里的 `schemaVersion` 描述树与合同字段的兼容面；派生实现由包版本表达，不再单独维护 `engineVersion`。
- 1.0.0：破坏性升级；旧 → 新对照与操作清单见 [MIGRATION.md](./MIGRATION.md)。
- 依赖基线：`@ultime/studio` / `@ultime/cli` 发版后，core 下次发版前更新 lockfile 到最新已发布版本并重建测试；已发布版本不追改。
- 0.11.2：`build` / `inspect` 共用配置加载；依赖基线对齐 `@ultime/cli ^0.4.0`；API、树与产物不变。
- 0.11.1：`readSeedFile` 校验对象形状；`inspect` 有 error 诊断时返回 1；`emitTokens` 按平台生成并复用 manifest。
- 0.11.0 升级 `@ultime/cli ^0.3.0`：CLI 入口改为异步，参数按命令级 flag 校验，未知参数退出 2；库 API、树与产物不变。
- 0.9.1 发布产物默认压缩；API、树与合同不变。
- 0.9.0 新增 `planGradient`（根出口与 `./studio`）：树、合同与产物不变，`engineVersion` 不变。
- 0.7.0 新增 `@ultime/core/studio` 选择 API；树、合同与派生值不变，快照只有 `engineVersion` 变化。
- 0.5.0 是契约刷新：`rim` → `highlight.ambient`，`bevel.highlight/shade` → `highlight.key` / `shade.key`；seed 的 `lightTint` / `ambientTint` / `rimAlpha` / `bevel` 改为 `lightColor` / `ambientColor` / `ambientAlpha` / `key`。不提供迁移器。
- 下游优先读 `kernel.json` 与公开出口，不依赖 `src/` 内部结构。
- 导出面按 semver 管理；升级前对比两份 `kernel.json`（版本 / 计数 / 合同摘要）即可看出差异。

---

## 开发

```bash
pnpm install
pnpm build          # 产物 + dist 库出口（含 bin）
pnpm ultime         # 开发态 CLI（vpx src/cli/index.ts）
pnpm build:tokens   # 只生成 token / manifest
pnpm test           # Vitest 回归
pnpm check          # 格式 / lint / 类型 / 守卫 / 产物同源
```

指定项目 seed：

```bash
pnpm build:tokens -- --seed path/to/theme.json
```

改了 `theme.example.json` 或 `src/model/**` 之后必须重跑 `build:tokens`；`check` 会拦下产物与源不一致的构建。

---

## 给 AI 与其他工具

- 机器入口是 `kernel.json` 与 `ultime-core schema --json`；不要让 agent 从 Markdown 里抄数值。
- 完整设计规范（取值理由、对比度与配对判据）不随包分发：由独立的设计规范 skill 提供，安装方式见项目入口。
- 包内 AI 入口是 [`llms.txt`](./llms.txt)（路由）与 [`SKILLS.md`](./SKILLS.md)（能力表）；`AGENTS.md` / `rules/` 只在仓库内维护。

---

## 许可

MIT，见 [LICENSE](./LICENSE)。
