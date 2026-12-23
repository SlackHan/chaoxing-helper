# 超星学习通助手开发约定 (AGENTS.md)

本文件为 `chaoxing-helper` 唯一工程规范，只记录代码本身无法直接推演的硬约束与外部协议避坑红线。

---

## 1. 开发与验证铁律

1. **严禁直接编辑构建产物**：所有代码修改必须在 `src/` 对应模块中完成，禁止手改 `chaoxing-helper.user.js`。
2. **改动必自检**：每次修改后必须执行：
   ```powershell
   node build.js   # 打包并执行 node --check 语法校验
   npm test        # 运行 node:test 白盒单元测试，必须 100% 通过
   ```
3. **发版版本号同步**：递增版本时同步修改 `src/meta.js`（`@version`）、`package.json`、`src/ui/template.js` 标题及 `README.md`，不再单独维护外部手册或手工里程碑表（版本历史以 Git Commit 为准）。

---

## 2. 超星外部协议与避坑红线（不可回退）

### 章节学习与视频/资源下载
- **测验 iframe 注入（`src/pages/cards.js`）**：URL 必须使用大写驼峰 `&knowledgeId=`，且 `workId` 必须取自 `item['jobid'].replace('work-', '')`（不可取 `item['workid']`），违者超星服务端验签报 `无效的权限,code=2`。
- **视频/音频进度汇报（`src/pages/cards.js`）**：签名统一走纯本地 `localMd5`（严禁依赖远端算签接口）；音频任务必须 `dtype = 'Audio'` 且 `rt = ''`（带 `rt=0.9` 会被判定参数异常）。
- **媒体下载防 403（`src/pages/cards.js`）**：严禁对视频硬拼 `d0.ananas.chaoxing.com/download/{objectId}`（网宿 CDN 报 403），必须从 `/ananas/status/{objectId}` 提取 `httphd` / `http` / `download`；下载优先走 `GM_download` 并附带合法 `Referer: vrefer`，降级打开链接时严禁加 `no-referrer`（`zc_nginx` 强制校验 Referer，须用 `no-referrer-when-downgrade`）。
- **挂机状态跨章接续（`src/pages/studentstudy.js`）**：挂机激活态必须持久化读写 `unrivalbacknow`，切换章节或刷新后自动恢复保活（Web Audio 静音振荡器 + Screen WakeLock）。

### 答题、匹配与跨帧通信
- **纯决策匹配核心（`src/matcher/index.js`）**：章节测验与独立作业共用 `resolveQuestionDecision()`，必须遵守：
  1. 清洗前置 `toCDB()` 全角转半角；
  2. 单选题先全文本精确匹配、再纯字母匹配、最后按选项长度降序包含匹配（防止英文句如 `"A computer"` 误判为选项 A，以及短选项截胡长选项）；
  3. 判断题使用整词语义映射（禁止字符集正则误把含 `e` 的 `true` 判错）；
  4. 主观简答题需将题库多要点分隔符 `#` / `###` / `===` 转为换行分段，同时保留 `C#` / `F#` / `#include` / 十六进制色值。
- **字体反爬按需解密（`src/utils/helpers.js`）**：答题前统一调用 `decryptFontIfNeeded()`；无 `.font-cxsecret` 时 0ms 同步放行，有加密字体时走 `Typr.js` + `localMd5` 原地还原（5s 超时兜底不阻塞主流程）。
- **跨 iframe 测验日志（`src/core/logger.js`）**：统一调用 `pushWorkLog()` 写入 `_w.top.unrivalWorkLogs` 队列并由外层 `drainWorkLogs()` 批量消费，禁止直接覆盖单字符串变量导致同帧盲猜吞日志。
- **面板开关解耦（`src/ui/panel.js`）**：通用开关由 `GM_getValue` 状态驱动（`bindToggleSwitch`），严禁通过读取按钮 CSS class 反推业务状态。

### 独立作业（`src/pages/assignment.js`）
- **UEditor 富文本写入**：`mooc2/work/dowork` 的填空题（`.Answer`）与简答题（`.eidtDiv`）均由 UEditor 托管，只写隐藏 `textarea.value` 提交时会被覆写清空；必须优先通过 iframe `src` 中的 `ueditorInstantX` 命中 `_w.UE.instants` 调用 `setContent()` + `sync()`，并在保存/提交前统一 `syncAllUEditors()`。
- **弹窗与安全闸门**：`src/core/env.js` 不得在独立作业页全局劫持 `window.confirm`（防用户手误）；自动提交默认关闭，且需保留命中率校验、含图/主观安全熔断、5 秒可取消倒计时及验证码弹窗中止机制。
