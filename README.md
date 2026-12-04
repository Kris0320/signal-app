# Signal

**中文** | [English](README.en.md)

给中文读者的前沿 AI 内容精选，每天早上更新。每篇文章、每条视频都配一段中文导读和一张证据卡：事实和原话都标出在原文里的位置，点一下就能跳过去核对。Signal 不打分，值不值得花时间，由你自己判断。

**[在线体验](https://signal-app-blush.vercel.app)** · 手机和 iPad 都做了适配（可以添加到主屏幕，像 App 一样使用）

| 文章列表 | 文章导读与证据卡 | 收听：中英对照 | 视频：图文模式 |
|---|---|---|---|
| ![文章列表：今日精选和每天新增的文章](assets/screenshots/01-articles.jpg) | ![文章页：中文导读、分节导读和读原文](assets/screenshots/02-article.jpg) | ![播放器：英文原文逐段朗读，下面一行 AI 翻译](assets/screenshots/03-player.jpg) | ![视频页图文模式：YouTube 预览图、听导读和听原话](assets/screenshots/04-video.jpg) |

## 为什么做

AI 内容多到看不完，其中不少很单薄：转述新闻、从不真正跑通的教程、念错的产品名。真正有价值的一手材料（实验室博客、研究者的帖子、长访谈）大多是英文的。Signal 每天挑几篇，在你花时间之前，先告诉你这条内容里到底有什么：两三句话的导读；具体的事实和原话，每条都链接到原文的时间点或句子；里面有没有推广；观点的出处；适合谁看。不打分，不排名，结论留给读者。

## 能做什么

- **文章**：帖子（X）、长文和播客。每天早上 8 点自动新增 2 到 3 篇，当天的头条配大图，其余是紧凑的列表，每条标明原文是什么时候发布的（如"昨天发布"、"2 周前发布"）。打开一篇，先看导读和证据卡；"读原文"在底部抽屉里打开原文，并定位到引用的句子，抽屉可以停在任意高度，中文导读和英文原文可以对照着读。
- **收听**：中文导读或英文原文，用自然人声朗读（Google Chirp 3 HD）。迷你播放条跟着你切换页签，可以收成边上的小圆点；全屏播放器打开就是逐段高亮的全文。打开"译"，每段英文下面会多一行中文（AI 翻译，按需生成）。背景可以选纯色、几张免费授权的照片，或者你自己手机里的图。
- **粘贴链接分析**：粘贴任意一篇文章的链接，Signal 按同样的规则当场生成导读和证据卡，每句原话都逐字核对过原文。
- **视频**：一屏一条视频（YouTube 和 B 站），上下滑切换。右上角可以在"图文"和"视频"之间切换：
  - **视频**模式直接播放；
  - **图文**模式用 YouTube 官方预览图做成可以左右滑的图片，自动用人声读中文导读，也可以听卡片上收录的英文原话，适合打不开 YouTube 的网络（中国大陆时区默认是图文）。
  - 两种模式都有按章节分段的进度条，证据卡从底部拉起，视频始终留在视线里。
- **活动**：AI 相关的线下活动，先选国家（中国、英国、美国）再选城市。伦敦的活动自动抓取，北京、上海、深圳、杭州、纽约、硅谷是人工整理的。
- **我的**：收藏的文章、视频和活动的概览，以及你让 Signal 分析过的文章。数据只存在你的浏览器里。在任何列表上长按卡片，可以收藏、取消收藏或标为不感兴趣；从列表页左边缘右滑可以返回。
- **图片**：每张图先判断形状和边缘颜色，再决定怎么放（用它自己的底色填充、完整显示，或者只在图小的时候裁切）。为了在任何网络下都能秒开，卡片用到的图片（分享图、头像、YouTube 预览图）在本站存一份小图，原图地址作为备用。
- **iPad**：文章列表和正文左右分栏，正文可以一键展开到全宽；横屏时底部导航变成左侧导航栏，视频页的证据卡放在视频旁边。

## 怎么做的

Signal 是我用 Claude Code 一步一步做出来的：方向由我定，效果我在手机上看，"还不对"也由我判断；代码由 AI 写，原因由 AI 去查。[docs/design/](docs/design/) 记录了这个过程，包括按原话保留的一整天修改意见（[2026-12-03](docs/design/2026-12-03-owner-feedback.md)）和一次改版前后的对比（[品质感改版](docs/design/2026-12-03-quality-pass.md)）。

产品规则写在 [docs/prd.md](docs/prd.md) 和 `CLAUDE.md` 里。每个技术问题都先做小实验再动手，结论在 [docs/spikes/](docs/spikes/)：B 站字幕能不能拿到，"跳到原句"在微信里能不能用，YouTube 逐字稿怎么读，播客怎么处理。每天的文章卡片由一个定时的云端任务起草（[docs/daily-routine.md](docs/daily-routine.md)），再由脚本把每一句原话和定位短语逐字对照原文检查；视频卡片目前还是手工做的。

Signal 最初是一个伦敦活动查找工具，那部分保留下来，成了现在的活动页，只收 AI 相关的活动。

## 现状

可以使用的原型。线上的卡片没有经过原计划的人工审核就发布了（这是我的决定，记录在 PRD 里）；标着"AI 建议"或"AI 判断"的内容是 AI 的判断。下一步是观察 3 到 5 位目标读者实际使用（PRD 第 4 节）。

---

## 开发说明

### 本地运行
页面会读取 JSON 文件，必须通过 HTTP 打开，直接用 `file://` 打开 `index.html` 会失败。

```bash
npm run serve         # python3 -m http.server 8000，然后打开 http://localhost:8000
```

想在同一 Wi-Fi 下的手机上试，把服务绑定到电脑的局域网地址，例如 `python3 -m http.server 8767 --bind 192.168.1.101`。`image-check.html` 会列出当前网络能打开哪些图片服务器。

`npm run dev` 会启动预览服务，并每 30 分钟刷新一次伦敦活动的数据源（`FETCH_INTERVAL_MS` 调整间隔，`AUTO_FETCH=0` 只启动服务）。

### 卡片和每日更新
- 手工卡片写在 git 忽略的 `research/` 目录里，用 `node scripts/videos/export-m0-cards.mjs` 导出到 `data/videos.published.json`（线上使用），同时检查缺失字段、出处取值、时间点和定位短语。数据格式见 [docs/plan-videos-tab.md](docs/plan-videos-tab.md) 第 5 节。
- 每天北京时间 8 点，云端任务按 [docs/daily-routine.md](docs/daily-routine.md) 发布 2 到 3 张文章卡片，写在 `content/daily/YYYY-MM-DD.md`，用 `node scripts/daily/check-card.mjs <文件>` 检查。
- `node scripts/thumbs/build.mjs` 为已发布卡片用到的图片生成小图（`assets/thumbs/`，列表在 `data/thumbs.json`），每日任务也会运行它；需要先 `npm install`（用到 sharp）。

### 服务端（Vercel 函数，`api/`）
| 文件 | 作用 | 环境变量 |
|---|---|---|
| `fulltext.js` | 读原文抽屉：打开时现场抓取正文，不存储。访客看到开头约 500 词，全文需要钥匙 | `SIGNAL_READ_KEY`；`SIGNAL_GUEST_KEYS`（格式 `key:YYYY-MM-DD,…`，到期后回到节选） |
| `tts.js` | 自然人声朗读（Google Chirp 3 HD）：文章导读和原文、视频导读和原话 | `GOOGLE_TTS_KEY`；可选 `GOOGLE_TTS_VOICE_ZH` / `_EN` / `_QUOTES` |
| `translate.js` | "译"：按段翻译读者正在读的原文，不存储，每个地址每天有上限 | 用 `ZHIPU_API_KEY` |
| `analyze.js` | 粘贴链接分析 | `ZHIPU_API_KEY`（免费的智谱 GLM），或 `ANTHROPIC_API_KEY`（仅钥匙持有者） |
| `img.js` | 图片中转：只转发已发布卡片上的图片，不存储 | 无 |

在设备上打开一次 `#readkey=<钥匙>` 就会保存钥匙（`#readkey=off` 删除）。主屏幕 App 有自己的存储，在那里连点"精选文章"标题五次可以输入钥匙。修改环境变量后需要重新部署。

### 活动数据
- `data/events.curated.json`：没有自动抓取的城市，人工整理的 AI 活动。只记录活动页面上写明的信息，不猜时间和价格。
- `scripts/connectors/`：伦敦的数据源（Imperial、KCL、LSE、UCL、Royal Society、Turing、Wellcome、Meetup），`npm run fetch` 刷新到 `data/events.json`。Meetup 需要凭据，配置方法见英文版 README。

### 文件结构
```text
signal-app/
├── CLAUDE.md, AGENTS.md       # 给 AI 的规则（两份保持一致）
├── index.html                 # 所有页面；底部导航：文章 · 视频 · 活动 · 我的
├── articles.js, .css          # 文章页签、文章页、读原文抽屉、播放器
├── videos.js, .css            # 视频页、共用播放器、图文模式、证据卡布局
├── styles.css, script.js      # 活动、搜索、通用布局
├── saved.js, saved-store.js   # 我的
├── press-menu.js, edge-back.js, img-timeout.js, frame.js
├── api/                       # Vercel 函数（见上表）
├── lib/article.js             # 服务端共用：正文抽取、段落、签名、限额
├── content/daily/             # 每日文章卡片（Markdown）
├── data/                      # 已发布卡片、活动、缩略图列表
├── assets/                    # 截图、背景图（bg/，来源见 CREDITS.md）、缩略图（thumbs/）
├── docs/                      # PRD、计划、技术实验、设计记录（中文）
└── scripts/                   # 导出、每日检查、缩略图、活动抓取
```
