# 电气工程师模拟器

在虚拟控制柜里摆放元件、接线、送电和排查故障。仿真引擎按实际接线计算电路状态，供教学练习使用。

[打开在线演示](https://johnhuasheng.github.io/project-gallery/play/engineer-simulator/) · [手机与电脑浏览](https://johnhuasheng.github.io/project-gallery/engineer-simulator/) · [作品目录](https://johnhuasheng.github.io/project-gallery/)

## 从这里开始

- [操作文档](https://github.com/johnhuasheng/engineer-simulator/tree/main/docs)
- [仿真源码](https://github.com/johnhuasheng/engineer-simulator/tree/main/src)
- [测试报告](https://github.com/johnhuasheng/engineer-simulator/blob/main/TEST_REPORT.md)

手机可查看项目介绍。在线操作建议使用电脑，部分交互依赖键盘、鼠标或 WebGL。

[MIT 许可](./LICENSE) · MIT 仅适用于 johnhuasheng 有权许可的原创程序代码。第三方代码、教程与示例、课程文档、数据、模型、硬件设计、字体和影音图片均保留各自权利及原许可。

---

## 原项目文档

# 电气工程师模拟器（Engineer Simulator）

在虚拟控制柜里安装元件、接线、送电、排障的教学游戏。电机转不转，由仿真引擎按你的实际接线算出来。

> 仅用于教学与娱乐。不连接、不控制任何真实设备，不能代替电工培训和安全操作规程。

## 在 Windows 上运行

| 方式 | 做法 |
|---|---|
| 最快 | 双击 `浏览器启动.bat`（或直接用 Chrome / Edge 打开 `dist-single/index.html`），无需安装 |
| 免安装桌面版 | 解压 `EngineerSimulator-*-win-x64.zip`，运行 `电气工程师模拟器.exe` |
| 从源码 | 安装 Node.js 20.19 以上的 LTS 版，双击 `安装.bat`，再双击 `启动游戏.bat`。安装时要下载一百多 MB 的 Electron，网速慢时可能要几十分钟；只想玩请用上面两种方式 |
| 生成安装程序 | 从源码安装后双击 `打包安装程序.bat`，结果在 `release/` |

程序没有代码签名，Windows 可能弹出 SmartScreen 提示。桌面版按 F11 切换全屏，Ctrl 加减号调整界面大小，Ctrl+0 还原。

## 开发命令

```
npm ci
npm run dev            # 开发服务器
npm test               # 引擎与关卡测试
npm run build && npm run test:e2e   # 浏览器实际操作测试，结果截图在 tests/shots
npm run build:single   # 单文件离线版
npm run dist:win       # Windows 安装包（NSIS 需在 Windows 上执行）
```

进度见 `PROGRESS.md`，未完成内容见 `TODO.md`，结构见 `ARCHITECTURE.md`，测试情况见 `TEST_REPORT.md`。
