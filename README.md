# 超星学习通助手 Next (chaoxing-helper)

> **版本**：v5.2.1 (2026 重构维护版) | **开源协议**：GPL-3.0-or-later  
> 轻量高效的超星学习通油猴辅助脚本，采用模块化架构、协议级调度与现代前端保活技术。
> 本项目基于原作者 `unrival` 的开源脚本重构增强（[GreasyFork #453287](https://greasyfork.org/zh-CN/scripts/453287) / [ScriptCat #379](https://scriptcat.org/zh-CN/script-show-page/379)），遵循 `GPL-3.0-or-later` 协议持续维护。

---

## 🚀 一键安装

确保浏览器已安装 **Tampermonkey (油猴)** 或 **ScriptCat (脚本猫)**，点击下方链接直接安装：

- 🟢 **[GreasyFork 安装（推荐）](https://greasyfork.org/zh-CN/scripts/612772)**
- 🐱 **[ScriptCat 脚本猫安装（国内推荐）](https://scriptcat.org/zh-CN/script-show-page/9844)**
- 🔗 **[GitHub Raw 安装](https://raw.githubusercontent.com/SlackHan/chaoxing-helper/main/chaoxing-helper.user.js)**
- ⚡ **[国内镜像加速安装](https://ghproxy.net/https://raw.githubusercontent.com/SlackHan/chaoxing-helper/main/chaoxing-helper.user.js)**

---

## 🌟 核心特性

- **真后台防休眠挂机**：基于 Web Audio API 静音振荡器与 Screen WakeLock 现代 API，多标签切换与页面最小化不掉线、不卡顿。
- **三级智能答题链路**：公共题库 -> 自定义备用题库 -> DeepSeek / OpenAI 大模型智能推理，自动注入课程学科语境。
- **字体反爬按需解密**：按需嗅探并还原 `font-cxsecret` 混淆字形，底层集成 `toCDB` 全角标准化，杜绝题目错乱与匹配落空。
- **独立作业自动作答与安全提交**：原生适配新版 `mooc2/work/dowork`（兼容旧版 `work/doHomeWorkNew`），提供非侵入式可拖拽悬浮面板、全题型支持（单选/多选/判断/UEditor 填空与主观简答）、有限并发队列、断点续答、点击速览平滑定位原题，以及含图题/主观题安全熔断与 5 秒可取消提交倒计时。
- **全题型支持与答题速览**：支持单选、多选、判断、多空填空与主观简答题；面板实时呈现答题表，未命中/盲猜醒目黄色高亮，支持一键点击复制。
- **原生直链下载与防盗链规避**：动态解析 `ananas` 真实流直链，集成 `GM_download` 一键直接保存到本地，规避 Nginx/CDN 403 拦截，提供直链复制以无缝接入 IDM / 迅雷。
- **极简双栏现代 UI**：左栏任务控制与持久化参数，右栏实时日志；提供任务资源直链下载与课程章节统计胶囊。

---

## 🤖 AI 答题快速配置

1. 在 [DeepSeek 开放平台](https://platform.deepseek.com/) 注册并获取 API Key（`sk-...`）；
2. 打开网课章节页面，展开面板中的**【题库与 AI 答题配置】**；
3. 填入 API Key，模型选择 `deepseek-flash`（日常推荐），点击 **`[保存配置]`** 与 **`[测试 API 与余额]`**；
4. 提示可用后，将标题旁状态切换为绿色 **`[已启用]`** 即可。

---

## 🛠️ 本地开发与构建

项目采用模块化拆分与架构瘦身设计（拆离静态模板与抽离通用逻辑），内置 `node:test` 零依赖单测套件，日常仅需维护 `src/` 中的各个子模块：

```bash
node build.js    # 零依赖单文件打包，输出至 chaoxing-helper.user.js 并完成语法自检
npm test         # 运行 Node 原生零依赖单元测试 (node --test tests/unit.test.js)
```

> 详细开发规约与避坑红线请参阅项目规则 [`AGENTS.md`](./AGENTS.md)。

---

## ✨ 相比原版的主要改进

- **重构为模块化工程**：拆离 HTML 模板与通用辅助逻辑，补齐 `node:test` 零依赖单元测试与本地 MD5 算签（不再依赖远端算签接口）。
- **新增独立作业自动作答**：完整适配新版 `mooc2/work/dowork` 与旧版作业页，支持 UEditor 填空/简答写入、断点续答、点击速览跳转以及含图题/主观题安全熔断与 5 秒可取消倒计时。
- **升级三级答题链路**：公共题库 -> 自定义备用题库 -> DeepSeek / OpenAI 兼容大模型推理，修复跨 iframe 日志覆盖与全角/短选项误判问题。
- **升级真后台防休眠与直链下载**：引入 Web Audio API 静音振荡器 + Screen WakeLock 跨章接续保活，并集成 `GM_download` 原生直链下载，规避 CDN 403。
- **合规化依赖加载**：字体解析库 `Typr.js` 改为通过 jsDelivr 固定提交哈希并附带 SHA-256 校验的 `@require` 引入，移除运行期动态代码执行。

---

## 🔒 权限与隐私说明

- **完全免费开源**：无广告、无推广返利、无会员收费。AI 答题为可选功能，需用户自行填写个人 API Key（仅保存在浏览器本地脚本存储中，直接请求用户配置的接口地址）。
- **外部依赖**：仅通过 `@require` 从 jsDelivr（固定 commit + SHA-256 完整性校验）加载开源字体解析库 [`photopea/Typr.js`](https://github.com/photopea/Typr.js)，遇到加密字体时按需拉取静态映射数据 `cxsecret.json` 并本地缓存。
- **匹配域名说明**：除 `*.chaoxing.com` 外，`*.edu.cn`、`*.ac.cn`、`*.nbdlib.cn`、`*.hnsyu.net` 用于兼容高校私有化部署的学习通平台。
- **`@connect *` 说明**：仅用于支持用户自定义备用题库 URL 及 OpenAI 兼容 API Base URL。

---

## ⚖️ 致谢与免责声明

1. 感谢原作者 `unrival` 开源原版脚本（`GPL-3.0-or-later`）；
2. 本脚本仅供前端自动化技术学习与编程交流使用，请勿用于商业谋利或违反学校规章制度的场景；
3. 使用本脚本所产生的一切后果由使用者自行承担，作者不对任何学分或账号异常负责。
