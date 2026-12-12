# MC Craft CAPTCHA · 我的世界合成表安全图形验证

基于 **我的世界（Minecraft）3×3 工作台合成表** 的零依赖安全图形验证套件，包含可嵌入的原生 Web Component SDK、服务端动态混淆 PNG 像素渲染引擎、HMAC-SHA256 签名挑战校验与一次性防重放核销后端，以及交互式集成演示控制台。

## 核心特性

- **经典 3×3 工作台交互**：给出随机目标产物，用户从含干扰材料的备选池中通过**拖拽或点击**填入 3×3 合成网格，支持右键/点击清除及键盘无障碍操作。
- **真实 MC 合成规则内核（234 款精选原版配方）**：
  - **有序可平移**（如工作台、火把、钻石剑、铁镐、熔炉、箱子、蛋糕、活塞、附魔台等）
  - **左右镜像对称**（如铁斧、铁锄、弓、钓鱼竿、剪刀）
  - **无序合成**（如末影之眼）
  - 严格校验空闲格，拒绝多余杂物干扰。
- **零依赖轻量架构**：纯 Node.js（内置 `http` / `crypto` / `zlib` / `fs`）+ 原生 Shadow DOM Web Component (`<mc-craft-captcha>`)，无需构建工具、无需安装任何 `npm` 第三方包或外部数据库。
- **标准图形验证码安全闭环**：
  - **零明文泄露**：发题接口仅返回随机 `slotToken` 与动态图片地址，不暴露任何物品 ID 或中文名称。
  - **服务端动态 PNG 扰动**：内置 329 款 128×128 我的世界原版物品与立体方块贴图，按每次请求种子实时合成 136×136 RGBA PNG，注入微平移（±2px）、像素块 RGB 亮度抖动、阴影、背景微粒与抗 OCR 干扰线，破坏静态图片 Hash 与模板匹配。
  - **防暴破与防重放**：`challengeToken` 与 `passToken` 均使用 HMAC-SHA256 签名；单题最多 3 次试错即作废；`passToken` 绑定一次性 `jti` Nonce，二次核销触发 `409 TOKEN_ALREADY_USED`。
  - **滑动窗口限流**：内置发题与校验接口的客户端频率限制。

## 目录结构

- [server.js](server.js) — 原生 Node.js HTTP 验证服务器与静态资源/演示入口
- [src/recipes.js](src/recipes.js) & [src/recipes-data.json](src/recipes-data.json) — 329 项物品元数据、234 款精选原版合成配方及工作台匹配器
- [assets/textures/](assets/textures) — 329 款 128×128 原版我的世界物品/立体方块贴图（PNG）
- [src/textures.js](src/textures.js) — 原版材质加载与缓存模块
- [src/png-encoder.js](src/png-encoder.js) — 零依赖纯 JS PNG 编解码器与抗 OCR 像素扰动引擎
- [src/captcha-service.js](src/captcha-service.js) — 挑战签发、尝试次数锁定、HMAC 签名及防重放核销服务
- [sdk/mc-craft-captcha.js](sdk/mc-craft-captcha.js) — 可嵌入 `<mc-craft-captcha>` Web Component SDK
- [public/](public/index.html) — 实战登录演示、实时报文审计、SDK 文档与合成图鉴参考
- [tests/](tests/captcha-security.test.js) — 单元测试与全链路安全集成测试

## 快速启动

```bash
# 1. 启动服务（默认监听 http://127.0.0.1:3080）
npm start

# 2. 运行全部单元测试与安全测试
npm test
```

打开浏览器访问 `http://127.0.0.1:3080` 即可体验实战演示、切换难度（简单 6 选材 / 标准 8 选材 / 困难 9 选材）与主题皮肤（经典石材 / 暗黑黑曜石），并在右侧实时查看安全报文审计与重放攻击拦截测试。

## 环境变量配置

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3080` | HTTP 监听端口 |
| `HOST` | `127.0.0.1` | HTTP 监听地址 |
| `DEMO_MODE` | `true` | 设为 `false` 可关闭 `/api/demo/*` 演示与图鉴参考接口 |
| `SITEVERIFY_SECRET` | 空 | 设置后 `/api/captcha/siteverify` 需携带匹配的 `X-API-Key` 或 `secret` |
| `CAPTCHA_CHALLENGE_SECRET` | 随机生成 | 挑战凭证 HMAC 签名密钥（多实例部署时请固定配置） |
| `CAPTCHA_PASS_SECRET` | 随机生成 | 通行令牌 HMAC 签名密钥（多实例部署时请固定配置） |
| `CORS_ORIGIN` | `*` | 跨域允许来源 |

## API 接口说明

1. `POST /api/captcha/challenge` — 签发新挑战（可选参数 `{ difficulty: "easy" | "normal" | "hard" | "mixed" }`）
2. `GET /api/captcha/sprite/:challengeId/:token.png` — 获取动态扰动图形（`target.png` 或 `<slotToken>.png`）
3. `POST /api/captcha/verify` — 提交 3×3 槽位数组 `{ challengeId, challengeToken, grid }`，校验通过后返回一次性 `passToken`
4. `POST /api/captcha/siteverify` — 业务后端一次性核销 `{ passToken }`（重复核销返回 `409 TOKEN_ALREADY_USED`）
5. `GET /api/captcha/stats` — 获取当前服务发题、通过、失败与重放拦截计数
