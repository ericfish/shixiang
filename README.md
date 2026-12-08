# 拾像 · 灵感素材库

[GitHub 开源仓库 ↗](https://github.com/ericfish/shixiang)

本地保存示例图片、提示词、来源与分类标签。当前收录 **45 篇小红书帖子、246 张图片、181 条提示词**。

## Mac 桌面版

在 Finder 中双击 `release/mac-arm64/拾像.app`，也可以将整个 App 拖到“应用程序”。这是 Apple Silicon 本机签名版本，未经 Apple 公证。离线浏览内置素材无需安装 Node 或 Python。

1. 使用“＋ 对话收藏”，粘贴一个完整链接，例如“只收藏这个帖子里的竖版风景，跳过封面 https://…”。
2. 查看候选图，继续输入“只保留第二张”，或手动勾选。按 Enter 发送，Shift + Enter 换行。新链接会替换当前候选图，先保存想保留的结果。
3. 点击“收藏 N 张”，素材库刷新。原图、预览、来源正文、标签和提示词会保存到本机。相同文件在桌面新增记录中按 SHA-256 去重。取消爱心仅移出“我的收藏”。
4. 遇到登录限制，点击“打开来源页 / 登录”，在独立窗口完成登录，再发送原链接。请使用可信链接。页面动态加载、站点限制或防盗链可能导致缺图。支持小红书图文详情、常规网页 img、og:image 和图片直链。每次分析前 20 个候选地址，每张上限 24 MB。

对话需要联网并已安装 Codex CLI，首次在终端运行 `codex login`。App 调用只读的 `codex exec`，使用默认登录凭据，忽略个人 CLI 配置。发送时会把指令、最近对话、网页标题、部分正文与缩放预览交给 Codex。请核对 AI 生成的标签和提示词来源。对话仅在当前窗口保留。

桌面版新增文件在 `~/Library/Application Support/拾像/Collection/`，爱心和整理记录在 App 的本地存储。退出 App 后备份整个 `~/Library/Application Support/拾像/`。桌面版与原浏览器收藏、下方源码维护流程各自独立。

### 开发和打包

在 Apple Silicon Mac 上使用 Node.js 22.12+，运行 `npm ci`，再运行 `npm run desktop` 开发或 `npm run package:mac` 构建。打包使用项目安装的 Electron 与 electron-builder。修改内置素材后先运行 `npm run build`。原网页测试用 `npm test`，需要 Python、Pillow 和 Chrome。打包后运行 `npm run test:desktop` 会在临时资料目录用两张纯色图执行两次真实 Codex 请求并校验重启。

## 打开网页素材库

- **直接浏览：** 双击项目根目录的 `index.html`。可以离线搜索、分类筛选、预览大图、收藏和复制提示词，无需安装运行环境。
- **保存分类修改到项目：** 双击 `启动素材库.command`，浏览器将打开 `http://127.0.0.1:8765/`。保留终端窗口即可继续使用，关闭终端会停止服务。也可以在项目目录运行 `python3 scripts/serve.py`。

网页中的“整理”可修改每张图片的分类与标签。通过本地服务打开时，修改保存到 `data/annotations.json`；直接打开 HTML 时，修改与收藏保存在当前浏览器，可以用左下角“导出分类与标签”备份。不同浏览器及 `file://`、`http://` 地址的收藏分别保存。

搜索支持标题、中文标签、画面描述和中英文提示词，多个词以空格分隔，表示同时匹配。点开卡片可查看完整提示词、结构拆解和来源记录，使用左右方向键切换素材。一个封面对应多条提示词时，可在预览中选择。

## 首批内容与来源

- 99 张示例图片；23 张封面、拼图或教程图。可按“素材类型”筛选。
- 16 条此前保存的提示词：正文文件保持原样，只添加了图片关联。
- 3 条从作者帖子正文提取的提示词。
- 10 条从武侠教程图片中转录的提示词，保留原始 OCR 文本与原始图片以供核对。
- 49 条根据无提示词图片分析编写的参考词，明确标注“图片反推”，没有推测模型版本、seed 或隐藏参数。

分类包括古风叙事、摄影与光影、科幻与机械、插画与风格、风景与建筑、巨物与奇境。每张图片都经过画面查看，添加了分类、标签、描述和提示词关联。同一张图片可属于多个分类，所以分类计数可以相加超过总数。

部分帖子包含同一主题的画面变体，与帖子通用提示词并不逐项一致。这些图片标记为 `post_reference`，预览中会显示说明。封面、教程文字、作者原图中的水印与边框均保留；下载的是帖子网页实际提供的图片文件，文件中记录下载尺寸与 SHA-256。

## 文件结构

```text
index.html                  可直接打开的素材库
web/                        网页样式与交互
index.json                  提示词索引，保留原有路径
prompts/
  general/                  原有通用提示词
  midjourney/               原有 Midjourney 提示词
  style-transfer/           原有风格转换提示词
  extracted/                从帖子正文或图中文字提取
  inferred/                 图片反推提示词
assets/
  images/<帖子ID>/          下载图片，按原帖顺序编号
  thumbnails/<帖子ID>/      本地缩略图
  manifest.json             逐图分类、标签、描述与提示词关联
sources/
  inbox.json                用户提交的链接队列
  xiaohongshu/<帖子ID>.json  来源、正文、作者与采集状态
  raw/<帖子ID>.json         网页返回的原始帖子数据
  attachments/<帖子ID>.docx 已核验的作者提示词附件
  ocr/                      图片文字的原始识别结果
data/
  annotations.json          网页中保存的分类与标签覆盖项（保存后产生）
  library.json              生成的完整素材索引
  library.js                供离线 HTML 加载的同内容脚本
scripts/                    采集、缩略图、构建与本地服务
tests/                      数据完整性与浏览器交互检查
.local/                     已忽略的专用浏览器会话与校验截图
```

## 以后添加帖子

可以继续把帖子链接发到这个项目的对话中。处理流程：

1. 将新链接追加到 `sources/inbox.json`，按帖子 ID 去重，保留原始 URL。
2. 使用专用浏览器登录小红书后运行采集脚本。已有成功帖子会跳过；失败项可重试，`--refresh` 可显式重新读取。
3. 运行缩略图脚本，逐图查看并补充 `assets/manifest.json`。与已有提示词对应时复用已有 ID；有作者原词时提取原词，无原词时编写并标记图片反推。
4. 更新 `index.json`，重新构建索引与检查引用。网页会自动显示新素材。

```sh
# 首次开发或新机器上安装浏览器检查与采集工具；日常离线浏览不需要 npm。
npm ci

# 为这个项目打开专用浏览器，在其中完成登录。
open -na '/Applications/Google Chrome.app' --args \
  --remote-debugging-port=9228 \
  --user-data-dir="$PWD/.local/browser" \
  --no-first-run https://www.xiaohongshu.com/

node scripts/collect_xiaohongshu.cjs
python3 scripts/prepare_images.py
# 此处需要查看新图片、提取或分析提示词，并补充逐图元数据。
python3 scripts/build_library.py
```

`prepare_images.py` 使用 Pillow；当前工作环境已具备。采集使用专用 Chrome 的登录会话，只读取队列中的帖子及其图片。不会在网页浏览时再次访问小红书。`curate_batch_001.py` 记录首次批次的视觉整理过程，后续单次添加无需运行它。

## 检查

```sh
npm test
```

校验本地图片可读取、文件哈希、来源覆盖、逐图分类标签、提示词引用、原词与反推来源，以及网页搜索、筛选、预览、剪贴板、收藏、手机布局和直接打开 HTML 的行为。浏览器检查使用本机 Google Chrome；常规网页本身无需 Chrome 或任何特定浏览器。
