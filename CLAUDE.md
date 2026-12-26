# 给后续开发者（含 Claude）

- 接手先读 `HANDOFF.md`（来龙去脉、现状、下一步）；完整需求在 `docs/原始需求.md`。
- 与用户用简体中文沟通。用户要求：不要每完成一小步就停下来问，未完成的如实记录。
- 红线：不用预设动画冒充仿真；不拿接线与标准答案比对判通关；不放没有功能的按钮；不宣称与商业 PLC 完全兼容。
- 改动 engine 或 levels 后跑 `npm test`；改动界面后跑 `npm run build && npx playwright test`，并看 `tests/shots`。
- 没有显卡的环境里 Playwright 用软件渲染，三维画面会慢，不能据此判断真机帧率。可用 `CHROME_PATH` 指定浏览器。
- 新增元件必须同时有电气行为、柜内外形、原理图符号、属性、故障、说明。
- 参考程序用 `parseLadder` 的文本写法，例如 `注释 | (I0.0 / Q0.0) !I0.1 = Q0.0`。
- 开工先读 `PROGRESS.md` 和 `TODO.md`，收工更新它们和 `TEST_REPORT.md`。
