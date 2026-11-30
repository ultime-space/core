# 04 · 版本与发布

> 定位：core 的两类版本、发布顺序与发布前检查。
> 适用版本：3.0.0（未发布）
> 关系：测试见 [`03-testing`](./03-testing.md)；发布由仓库 owner 按本清单执行。

---

## 两类版本

| 版本 | 位置 | 管什么 |
|---|---|---|
| 包版本 | `package.json` | semver，对外安装与兼容判断；也是派生实现的版本 |
| `schemaVersion` | `src/version.ts` → `kernel.json` | 树与合同字段的兼容面 |

- 派生实现不再单独维护 `engineVersion`；同 seed 同包版本应逐字节稳定。
- 包按 semver：破坏性变更走 major，并写进 README「版本与兼容」与 CHANGELOG。
- 改轴 / 命名 / 值形态 = 契约变更，一次改完：模型、合同、产物、README、AI 文档同批。
- 下游兼容以 `kernel.json` 为准，不以包版本的直觉判断。

## 发布顺序

`@ultime/cli` → `@ultime/studio` → `@ultime/core`。被依赖者先发；依赖写已发布版本范围（如 `^0.1.2`），不写 `workspace:*`。

## 发布前内容与边界

- 对外发布物只写做什么与归属；不写「不做」清单，没写即不做。
- 不含内部目录 / 内部路径 / 内部包名 / 路线图 / 未发布内容 / 其它产品名。
- 公开文档只写当前可用能力，不写计划、进度或内部决策。
- 代码注释只补充非显然原因、约束与平台差异，不写流程、日期、内部路径或变更日志。
- `CHANGELOG` 只写本产品；版本条目正文不重复日期。
- 新增内容逐项核对：值 / 参数进 core，用法 / 策略归上层；是否有真实消费者；是否出现第二套机制。

## 发布前检查

- [ ] `pnpm check` 与 `pnpm test` 全绿
- [ ] `pnpm build` 后 `git diff` 产物符合预期
- [ ] `npm pack --dry-run` 内容正确（`dist` 在、测试与临时文件与 `src` 不在）
- [ ] `exports.types` 指向 `dist/*.d.ts`，安装后类型解析不依赖源码
- [ ] `package.json` 版本、tag、`CHANGELOG.md` 三者一致
- [ ] README「版本与兼容」已更新（契约变更时）
- [ ] AI 文档同步：`rules/` / `llms.txt` / `SKILLS.md` / `AGENTS.md` 的版本戳与能力表已更新
- [ ] 包内配套设施：`npm pack --dry-run` 含 `llms.txt` / `SKILLS.md`，且与 `exports` 对齐
- [ ] 根仓 `pnpm ai-docs:check` 通过
- [ ] 对外内容审计：无内部路径 / 内部包名 / 路线图 / 未发布内容 / 其它产品名；无「不做」清单

## 反例

- 只升 `package.json`，忘了 `schemaVersion`：结构契约与包版本不一致，下游无法判断兼容性。
- 发版后才补 `SKILLS.md`：安装到的包与 AI 读到的能力表不是同一版本。
