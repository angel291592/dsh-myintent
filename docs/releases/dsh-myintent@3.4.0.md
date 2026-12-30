## dsh-myintent 3.4.0 · 可选纠偏提醒，默认关闭

**Optional correction alerts, off by default.** dsh-myintent 3.4.0 adds a **Try correction alerts** setting with a separate **Try change and failure alerts** switch, off by default. Turn it on for a session and reload the plugin to give it a try; turn it off and reload to return to the previous behavior. When enabled, the plugin watches for two signals: you change your request in conversation (for example, saying not to use one approach and to use another), or a tool step reports a failure. It may then show one short reminder in the conversation asking the assistant to check whether the saved requirements still match or whether the current state is complete before continuing. It does not block actions, undo changes, edit requirements, run tests, or start automatic intent drafting right away. A reminder is only a hint that something might have been missed; some cases may be missed or the reminder may be unnecessary. Correction effectiveness has not been measured in a controlled study. Classic mode remains the default and its behavior is unchanged.

**What stays the same.** Intent records, permissions, approvals, feedback, checks, saved record formats, automatic updates, tool behavior, and the DeepSeek Harness compatibility range `^0.3.0-rc.5 || ^0.4.0-rc.1` are unchanged. The setting applies to new turns after the plugin reload; the settings card explains that a reload is required after saving. Turning the feature off stops new correction alerts; reminders already shown stay in the conversation history.

### Upgrade / install

```bash
dsh plugin --profile <profile> add dsh-myintent@3.4.0
```

Upgrading from 3.3.0, 3.2.0, or 3.1.0 keeps saved records and their format. See the [plugin guide](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md) for compatibility, settings behavior, and recovery.

**Turning it off or rolling back.** Turn off **Try change and failure alerts** in the plugin settings and reload the plugin. To return to the previous release, uninstall 3.4.0 and install 3.3.0. Saved records and session formats are unchanged.

### Verification

Before publication, the implementation passed 12 syntax checks, all eight Node test files (**156/156**), the offline documentation and front-matter checks, and `git diff --check`. A separate acceptance suite frozen before the final fixes passed **32/32** across five files, covering memory and classifier cases, authority and version rules, tool and evidence pairing, pilot replay and host behavior, and a real temporary workspace. A packaged DeepSeek Harness `0.4.0-rc.2` host with a local scripted model endpoint loaded the pilot, injected its system-prompt guidance, delivered the reminder in the outgoing model request, allowed the tool call to complete unblocked, and left classic mode unchanged. The raw-blob tarball built from candidate commit `913ffef8eae00f5f5cc2d89651f8bf588e9f0278` has 18 files and is 93,682 bytes with SHA-256 `f3ab1a3702fa99af25459532596902cbedeb7c1abd9a15d6b5723ea4edb982d7`, SHA-1 `189165ccdfdfc05dd106001ec2d8342b116d9499`, integrity `sha512-+tKZ0R6c1XDBRkoiDDXsKtGz7xbm08xqAh95TjbkEtOKncKkFOIqu0ztdmhiyS1dMAjWtSugyNmG3iXjq/40ZA==`, and content digest `199f9025bb6c40319b4500c931dbd983113ae4bba8067e0423585bdf39271a97`. The official DSH `0.4.0-rc.2` CLI installed that tarball into a fresh process-local profile: version `3.4.0`, engine range `^0.3.0-rc.5 || ^0.4.0-rc.1`, 18 files, `client.js` SHA-256 `87694d31f0eda25dc3d439e2633f61218f6b64c890b908b7278b7c0cf0b77f06`, and a composed `dsh-myintent` layer; removal cleared the dependency and layer.

CI run [52791847830](https://github.com/angel291592/dsh-myintent/actions/runs/52791847830) passed offline-gate on the final tagged commit `cca6c21f8cff530b96ce33df14c7641bc783d996`, and release run [52792089156](https://github.com/angel291592/dsh-myintent/actions/runs/52792089156) completed attempt 1 with every step successful. `dsh-myintent@3.4.0` is npm `latest` and the public, non-draft, non-prerelease, latest GitHub Release; the public tarball downloaded with `npm pack` is byte-identical to the built tarball (18 files, 93,682 bytes, SHA-256 `f3ab1a3702fa99af25459532596902cbedeb7c1abd9a15d6b5723ea4edb982d7`, SHA-1 `189165ccdfdfc05dd106001ec2d8342b116d9499`, integrity `sha512-+tKZ0R6c1XDBRkoiDDXsKtGz7xbm08xqAh95TjbkEtOKncKkFOIqu0ztdmhiyS1dMAjWtSugyNmG3iXjq/40ZA==`). The GitHub Release asset has the same size and SHA-256 digest. npm's SLSA provenance binds tag `dsh-myintent@3.4.0` to commit `cca6c21f8cff530b96ce33df14c7641bc783d996` and run `52792089156` attempt 1; its subject SHA-512 digest `fad299d11e9cd570c1464a220c35ec2ad1b3ef16e6d3cc6a021f794e36e412d38a9dc2a414e22abb4ced766862c92d5d3008d6b52ba0c8d986de25e3abfe3464` matches the downloaded bytes. The official DSH `0.4.0-rc.2` CLI installed the public npm package into another fresh process-local profile: version `3.4.0`, engine range `^0.3.0-rc.5 || ^0.4.0-rc.1`, 18 files, `client.js` SHA-256 `87694d31f0eda25dc3d439e2633f61218f6b64c890b908b7278b7c0cf0b77f06`, and the composed `dsh-myintent` layer; removal cleared the dependency and layer.

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.4.0) · [All releases](https://github.com/angel291592/dsh-myintent/releases)

---

## dsh-myintent 3.4.0 · 可选纠偏提醒，默认关闭

**可选纠偏提醒，默认关闭。** dsh-myintent 3.4.0 在插件设置中新增「试用纠偏提醒」，其中单独的「试用改口与失败提醒」开关默认关闭。在会话中打开该开关并重新加载插件后即可试用；关闭并重新加载即可恢复之前的行为。开启后，插件会留意两种信号：你在对话中改变要求（例如改口说不用某种做法、改用另一种），或某个工具步骤报告失败。这时它可能会在对话里显示一条简短提醒，请助手检查已保存的要求是否仍然对得上，或当前状态是否已经完整。它不会拦截操作、撤销更改、改写要求、运行测试，也不会立刻开始自动起草意图。提醒只提示「可能漏了」，有些情况可能识别不到，或者这条提醒其实没必要；纠偏效果尚未经过对照研究测量。经典模式仍是默认模式，行为不变。

**保持不变的部分。** 意图记录、权限、审批、反馈、核对、保存记录格式、自动更新、工具行为，以及对 DeepSeek Harness 的兼容范围 `^0.3.0-rc.5 || ^0.4.0-rc.1` 都不变。该设置在插件重新加载后对新回合生效；设置卡会说明保存后需要重新加载。关闭功能后不再出现新的纠偏提醒；此前已经发出的提醒会留在对话记录里。

### 升级 / 安装

```bash
dsh plugin --profile <配置名> add dsh-myintent@3.4.0
```

从 3.3.0、3.2.0 或 3.1.0 升级时，已保存的记录及其格式不变。兼容范围、设置行为与恢复办法见[插件说明](https://github.com/angel291592/dsh-myintent/blob/main/docs/dsh-plugin.md)。

**关闭或回退。** 在插件设置里关闭「试用改口与失败提醒」并重新加载插件。若要回到上一个版本，卸载 3.4.0 后安装 3.3.0。已保存的记录和会话格式不变。

### 验证

发布前，实现通过了 12 项语法检查、全部八套 Node 测试（**156/156**）、离线文档与前置元信息检查，以及 `git diff --check`。一份在最终修复前冻结的独立验收套件通过了 **32/32**，覆盖五份文件：内存与分类器场景、权限与版本规则、工具与证据配对、试运行回放与宿主行为，以及真实临时工作区。打包后的 DeepSeek Harness `0.4.0-rc.2` 宿主配合本地脚本化模型端点加载了试运行模式，注入了系统提示指导，在发往模型的请求中送出了提醒，允许工具调用无阻塞完成，并确认经典模式保持不变。从候选提交 `913ffef8eae00f5f5cc2d89651f8bf588e9f0278` 的原始字节构建出的压缩包为 18 个文件、93,682 字节，SHA-256 为 `f3ab1a3702fa99af25459532596902cbedeb7c1abd9a15d6b5723ea4edb982d7`，SHA-1 为 `189165ccdfdfc05dd106001ec2d8342b116d9499`，integrity 为 `sha512-+tKZ0R6c1XDBRkoiDDXsKtGz7xbm08xqAh95TjbkEtOKncKkFOIqu0ztdmhiyS1dMAjWtSugyNmG3iXjq/40ZA==`，内容摘要为 `199f9025bb6c40319b4500c931dbd983113ae4bba8067e0423585bdf39271a97`。官方 DSH `0.4.0-rc.2` 命令行把该压缩包安装到全新的进程局部配置中：版本 `3.4.0`、兼容范围 `^0.3.0-rc.5 || ^0.4.0-rc.1`、18 个文件、`client.js` SHA-256 `87694d31f0eda25dc3d439e2633f61218f6b64c890b908b7278b7c0cf0b77f06`，组合层包含 `dsh-myintent`；移除后依赖和组合层均消失。

CI 运行 [52791847830](https://github.com/angel291592/dsh-myintent/actions/runs/52791847830) 在最终打标签的提交 `cca6c21f8cff530b96ce33df14c7641bc783d996` 上通过 offline-gate，发布运行 [52792089156](https://github.com/angel291592/dsh-myintent/actions/runs/52792089156) 第 1 次尝试全部步骤成功。`dsh-myintent@3.4.0` 是 npm `latest`，也是公开、非草稿、非预发布且最新的 GitHub Release；用 `npm pack` 下载的公开压缩包与构建产物逐字节一致（18 个文件、93,682 字节，SHA-256 `f3ab1a3702fa99af25459532596902cbedeb7c1abd9a15d6b5723ea4edb982d7`，SHA-1 `189165ccdfdfc05dd106001ec2d8342b116d9499`，integrity `sha512-+tKZ0R6c1XDBRkoiDDXsKtGz7xbm08xqAh95TjbkEtOKncKkFOIqu0ztdmhiyS1dMAjWtSugyNmG3iXjq/40ZA==`）。GitHub Release 附件的大小与 SHA-256 摘要一致。npm 的 SLSA 来源证明把标签 `dsh-myintent@3.4.0` 绑定到提交 `cca6c21f8cff530b96ce33df14c7641bc783d996` 与运行 `52792089156` 第 1 次尝试；其 subject 的 SHA-512 摘要 `fad299d11e9cd570c1464a220c35ec2ad1b3ef16e6d3cc6a021f794e36e412d38a9dc2a414e22abb4ced766862c92d5d3008d6b52ba0c8d986de25e3abfe3464` 与下载到的字节一致。官方 DSH `0.4.0-rc.2` 命令行把公开 npm 包安装到另一份全新的进程局部配置中：版本 `3.4.0`、兼容范围 `^0.3.0-rc.5 || ^0.4.0-rc.1`、18 个文件、`client.js` SHA-256 `87694d31f0eda25dc3d439e2633f61218f6b64c890b908b7278b7c0cf0b77f06`，组合层包含 `dsh-myintent`；移除后依赖和组合层均消失。

[npm](https://www.npmjs.com/package/dsh-myintent/v/3.4.0) · [全部版本](https://github.com/angel291592/dsh-myintent/releases)
