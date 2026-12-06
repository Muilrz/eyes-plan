# EyeCare · 术后用药管理

面向半飞秒术后个人护理的移动端 PWA。可记录每次实际滴药时间、查看下一种药的最早可用时间、登记药物用完，以及管理疗程、历史和复查。初始医嘱来自项目提供的表格，剂量和用眼由用户按医生医嘱填写。

## 本地运行

需要 Node.js 22.12 或以上。建议使用 Node.js 24。

    npm ci
    npm run dev

开启开发服务器后，打开终端显示的地址。测试离线和安装时请使用生产构建和预览：

    npm run build
    npm run preview

生产预览默认地址为 http://localhost:4173。同一台电脑浏览器可以通过 localhost 验证 Service Worker。手机请用 HTTPS 部署地址进行安装与离线验收。

## GitHub Pages

线上地址为 [EyeCare](https://muilrz.github.io/eyes-plan/)。推送到 `main` 后，GitHub Actions 会测试、构建并发布站点。仓库的 Pages 发布来源设为 GitHub Actions。 [GitHub Pages 配置说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

部署流程从 Pages 获取站点子路径，应用资源、安装图标和 Service Worker 都使用该路径。已有本地或 Vercel 记录可在旧地址导出 JSON，再到新地址导入。

## 部署到 Vercel

1. 将项目推送到自己的 Git 仓库，在 Vercel 导入仓库，项目框架选择 Vite。
2. 仓库内的 vercel.json 指定 npm ci、npm run build 和 dist 输出目录。普通部署不需要环境变量。
3. 使用生成的 HTTPS 地址访问。首次联网打开后等页面资源缓存完成，再尝试断网重开。

页面导航采用 URL hash，四个入口均由同一静态页面处理。构建会生成 dist/manifest.webmanifest 与 dist/sw.js。部署参数见 [Vite 在 Vercel 上的部署指南](https://vercel.com/docs/frameworks/frontend/vite)。

## 添加到手机主屏幕

- **iPhone**：使用 Safari 打开 HTTPS 地址。点分享按钮，选择「添加到主屏幕」。如果显示「作为网页 App 打开」，开启该选项，点「添加」。[Apple 操作说明](https://support.apple.com/en-ie/guide/iphone/iphea86e5236/27/ios/27)
- **Android**：使用 Chrome 打开 HTTPS 地址。点右上角菜单，选择「添加到主屏幕」，继而选择「安装」。部分版本直接显示「安装应用」。安装入口出现时，也可在 EyeCare 设置中点「安装 EyeCare」。[Chrome 操作说明](https://support.google.com/chrome/answer/9658361?hl=zh-Hans&co=GENIE.Platform%3DAndroid)

安装后从主屏幕图标重新打开。浏览器和主屏幕应用的存储隔离行为因平台而异。如果新入口未显示原记录，先在原入口导出 JSON，再在新入口导入。

## 用药规则与记录

- 初始手术日期为 2026-12-05，术后当天记为第 0 天。用药起始日为 2026-12-06。早、中、晚、睡前的初始计划时间为 08:00、12:00、18:00、22:00，在设置中可修改。
- 从已确认的停药日期当天起停用。修改手术日期会重新推算尚未预约的复查日期。固定停换药日期在对应药品中单独维护。8 号药的 2027-01-03 是待确认日期，医生确认前仍按已录入的疗程生成任务。
- 在「设置 → 药品与医嘱」展开药品。保存医嘱更新开始在当前时段生效，已完成与明确标记的漏滴记录会保留。登记 3 号用完后按医嘱切换至 6 号，本时段已经滴过 3 号时保留这笔记录。4、6 号用完后登记停用。
- 现场打卡时以设备实际时间校验不同药物的间隔。显示的最早时间向上取整至分钟，判断精确到毫秒。可以手动切换时段和选择本轮药物。计划早上时间前的跨午夜记录可归入前一日睡前。
- 时段结束后仍无记录的任务按漏滴显示。补录或更正只保存已经发生的实际用药，复查结果及医嘱笔记可在复查节点编辑。
- 历史保留原任务日期和记录当时的本地时刻。药物间隔基于绝对时间戳，切换时区后按设备当前时区显示。系统时钟回拨导致现有记录落入未来时，确认按钮会暂停，直到设备时间恢复或记录得到更正。
- 数据和照片都存于当前浏览器的 LocalStorage。JSON 备份包含用药、医嘱、复查、照片和偏好。导入会替换当前数据，请将备份保存在可信位置。清除浏览器站点数据或更换域名后可通过备份恢复。

## 测试

    npm test
    npm run build
    npx playwright install --no-shell chromium webkit
    npm run test:e2e

Vitest 覆盖疗程边界、条件换药、时间计算和存储校验。Playwright 以生产预览运行，覆盖安卓 Chromium、iPhone WebKit 和桌面 Chromium 配置，检查安装资源、断网重载、本地记录、多时区、备份和 320 像素窄屏。测试输出位于 test-results。

## 项目结构

- src/config 初始医嘱
- src/domain 数据模型、复查节点与校验规则
- src/services 每日任务、用药间隔、记录与备份
- src/stores Zustand 状态和 LocalStorage 写入
- src/pages 四个页面和交互
- public/icons 与 public/images 应用图标和首页插画

首页猫咪插画由内置 ImageGen 生成。使用的提示词为「A single charming original white kitten mascot for EyeCare, a pink and white eye-drop care mobile app, inspired by classic Hello Kitty kawaii stationery. Isolated transparent background genuine alpha. Crisp refined flat vector-like sticker illustration, front-facing rounded white cat head and small body, black tiny oval eyes, small warm yellow oval nose, sparse whiskers, a big two-loop rose-pink bow on its right ear, holding one small pink and white eye drop bottle with a tiny droplet pictogram. Soft rose-colored thick clean outline, no black broad outlines, pale blush cheeks, subtle pale pink shadows. One or two tiny pink sparkle or heart shapes close alongside. Centered compact bust composition with no cropping and minimal transparent padding, legible reduced to 100 pixels. No background, no text, no slogans, no border, no watermark. Boutique Japanese stationery, cheerful and gentle.」

