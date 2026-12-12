# 谷地工坊（个人 fork）

这是 `Stry233/PetitMaker` 的个人 fork，仓库主人长期用它做《星布谷地》岛建规划。
首要目标：**能一直合并上游更新**。

## 分支

- `main`：只用来同步上游，不在上面提交。
- `qingqing`：自己的改动全在这里。
- `origin` 是自己的 fork，`upstream` 是原作者，两个都保留。

## 改代码的规矩

- 新功能尽量放新文件 / 新模块；原有文件只加最少的接线代码。尤其少动 `src/core/commands/` 和 `src/rules/`。
- 改地图的功能必须走命令通道（`core/commands/command-executor`），不能直接改 `GridState`，不能绕过规则校验。
  - 命令只用 `core/model/command-build.ts` 里的构造函数生成。
  - 一组连续修改走一次 stroke / transaction，结束时 commit，撤销才是一步。参考 `src/editor/operations/generate.ts`。
- 分层：模块只能引用同层或更低层（定义在 `scripts/layers.mts`）。
- 界面文字要在 `src/i18n/locales/` 的每个语言文件里都加，否则类型检查过不了。
- 不替换、不二次分发原作者的美术素材、logo 和名称（保留所有权利，见 `docs/ASSET_LICENSES.md`）。
- 代码许可是 FSL-1.1-ALv2（不是 Apache-2.0；每个版本发布两年后才转 Apache-2.0）。私人使用和修改可以，不能拿去做同类的商业服务。
- 仓库是公开的：不写 API key、密码、服务器地址。

## 改完要过的检查

```bash
npm run test:run
npm run lint
npx vitest run --project contracts   # 新增模块后跑：检查分层引用等
```

- `qingqing/known-failures.txt`：原版自带的失败 / 超时用例，部署时放行。上游修好了就删掉对应行。不要把自己改出来的失败加进去。
- VPS 只有 2G 内存：`npm run build` 会把内存用光被系统杀掉，全量测试会超时。**不要在 VPS 上跑这两样**，交给 GitHub Actions。本地只跑相关测试：`npx vitest run --project 'unit-*' <文件>`。
- Node 24 装在 nvm 里，先 `. ~/.nvm/nvm.sh`。系统自带的 Node 22 有别的服务在用，别动。

## 部署与同步

- `./deploy.sh`：推送 `qingqing` → GitHub Actions（`.github/workflows/qingqing-build.yml`）跑 lint、contracts、全量测试和打包 → 下载成品发布到 `~/www/petitmaker`。测试不过就不发布。要十几分钟，用后台方式跑。
- `./sync-upstream.sh`：同步上游 → 合并 → 调用 `deploy.sh`。有冲突会停下，不自动解决。
- 网页服务是用户级 systemd：`petitmaker-web`（nginx，只听本机）和 `petitmaker-tunnel`（Cloudflare 隧道），不需要 sudo。
- 本机的域名和密码记在仓库外：`~/work/PROGRESS.md`、`~/.config/petitmaker/`。

## 项目结构要点

详细文档：`docs/ARCHITECTURE.md`。

| 目录 | 内容 |
|---|---|
| `src/core/` | 数据模型、命令执行器、地形几何。最底层 |
| `src/rules/` | 游戏建造规则，一类规则一个文件 |
| `src/config/catalog/` | 物品 / 建筑数据，一个物品一个 JSON |
| `src/config/maps/` | 内置星球模板 |
| `src/state/` | Zustand store、清单、统计 |
| `src/tools/` | 画笔、放置、生成器、宏 |
| `src/editor/` | 编辑器动作（界面和测试共用） |
| `src/io/` | 存档、导入导出、分享图 |
| `src/agent/` | AI 助手 |
| `src/view/` | 2D（PixiJS）和 3D（Three.js）视图 |
| `src/ui/` | React 界面 |

### 规则校验

- 规则用 `src/rules/define.ts` 的 `definePreRule`（执行命令前拒绝）或 `definePostRule`（一笔结束后检查并回退）声明。
- 在 `src/rules/index.ts` 的 `ALL_RULES` 里注册，顺序有意义；提示文字在 `rules/messages.ts` 和各语言文件。
- 物品的放置限制大多由 JSON 里的 `traits` 决定（`rules/placement.ts`），常常不用写新规则。

### 游戏出新建筑时

1. `src/config/catalog/<分类>/` 加 `<id>.json`（名称、占地、负荷、数量上限、traits），可选 `<id>.model.json`（3D 模型）。
2. 在同目录 `index.ts` 里引入。
3. 图标 PNG 放 `src/assets/icons/catalog/`。
4. id 追加到 `src/io/share/codec/catalog-order.ts` **末尾**。这个顺序就是分享图的编码格式，只能追加。
5. 跑测试（`footprint-baseline`、`catalog-order` 会核对）。

**优先等上游更新。** 自己先加物品，会让分享图和原版不兼容，以后合并 `catalog-order.ts` 也会冲突。

### 存档格式

- JSON：`src/io/save/`，`SaveFile` 带 `version` 字段，迁移链在 `save/format/migrate.ts`。fork 里不要改版本号或已有字段含义。
- 分享图：`src/io/share/`，图片底部的 PetitGlyph 色带存完整地图，带 Reed-Solomon 纠错和 SHA-256 校验。
- 自动存档：`src/io/storage/autosave.ts`，存在浏览器 localStorage，只有当前这一张。

### AI 助手

- `src/agent/providers/`：浏览器直连模型服务，key 由用户在界面里填。
- 服务商列表在 `defaults.ts`，含自定义 OpenAI 兼容接口（`custom`）。自定义地址必须是 HTTPS（本机回环除外），对方要允许跨域。
- 工具定义在 `src/agent/tools/`，改地图同样走规则校验；提示词在 `src/agent/prompts/`。
