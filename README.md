# 脆皮解压工坊 · Crunchy 3D Lab

基于 **Three.js + Vite** 打造的纯离线 3D 脆皮捏捏 / 刮肥皂 / 史莱姆解压互动网页玩具，支持移动端 9:16 竖屏触控与桌面浏览器体验。

**在线试玩：<https://yuanyuanma03.github.io/crunchy-3d-lab/>**（首次点击页面开启双耳立体声 ASMR）

## 效果预览

| 冰脆蜜桃 | 破壳弹飞 & `> o <` 眯眼 | 千层脆皂 | 焦糖布蕾 |
| :---: | :---: | :---: | :---: |
| ![冰脆蜜桃](docs/preview-peach.png) | ![破壳落盘](docs/preview-crack.png) | ![千层脆皂](docs/preview-soap.png) | ![焦糖布蕾](docs/preview-pudding.png) |

## 核心特性

- **有厚度的立体 Voronoi 碎壳**：UV 空间多边形分区 + 单 DrawCall 动态合批渲染，按压裂开可见真实厚度断面、半透明水润果冻软芯与隐藏彩色微珠。
- **四态碎壳物理 + 落盘二次碾碎**：完整包裹 → 裂开翘起 → 二次碎化半嵌入 → 真正剥离弹飞落盘弹跳堆积；手指划过托盘上的掉落碎壳，还能继续“咔嚓咔嚓”二次碾碎成细碎彩晶。
- **五款 3D 解压造型 + 萌系立体 3D 五官**：
  - 🍑 **冰脆蜜桃**：粉白渐变厚蜡壳 + 爆珠蜜桃软芯
  - 🧼 **千层脆皂**：三层马卡龙彩虹方皂，划过削飞彩色脆皂片
  - 🌌 **银河史莱姆**：玻璃糖薄脆壳 + 超慢回弹高透星云流变泥 + 星光微珠
  - 🍮 **焦糖布蕾**：深琥珀厚焦糖顶壳 + Q 弹金黄奶冻芯
  - 🍓 **莓果雪媚娘**：雪白厚蜡壳 + 树莓红流心强反差 + 嫩绿双叶
  - 每款配备贴合曲面的 3D 立体五官，支持自然眨眼、按压破壳变 `> o <` 舒服眯眼并随软芯同步凹陷回弹。
- **多维解压交互**：
  - 👆 **按压揉捏** / 🔪 **剥壳切皂** / 🔄 **360° 转视角** / ✨ **DIY 重新淋蜡**
  - ❄️ **冰箱温度系统**（`-4°C 冰脆` / `22°C 室温` / `36°C 手温`，真实改变硬度、霜感、崩飞力度与音色明暗）
  - **托盘材质切换**（描金陶瓷盘 / 胡桃木盘，不同弹性与落盘音色）
  - **双耳立体声 Web Audio ASMR**：零外链音频，按屏幕点击位置实时做左右声道声像定位（`StereoPannerNode`）。
- **零外部 CDN，纯离线构建**：完整打包产物压缩后约 140 KB gzip，便于部署至 GitHub Pages、静态托管或移动端 H5 平台。

## 快速开始

需要 Node.js 18+：

```bash
npm install
npm run dev
```

打开终端输出的地址（默认 `http://127.0.0.1:8404/`）即可试玩。

### 生产构建与本地预览

```bash
npm run build
npm run preview
```

构建产物位于 `dist/` 目录，使用相对路径（`base: './'`），无外部 CDN 依赖。

## 项目结构

```text
├── index.html          # 页面入口与移动端竖屏布局
├── vite.config.js      # Vite 离线构建配置
├── src/
│   ├── main.js         # Three.js PBR 舞台、光照、托盘与射线交互
│   ├── toys.js         # 5 款 3D 造型参数曲面、温度与托盘材质预设
│   ├── deform.js       # 3D 局部软芯凹陷与体积守恒慢回弹场
│   ├── wax-shell.js    # 周期性 Voronoi 立体厚蜡壳与隐藏微珠系统
│   ├── debris.js       # 落盘弹跳堆积与托盘二次碾碎细蜡渣物理
│   ├── face.js         # 贴合曲面的萌系 3D 五官与眨眼/眯眼互动
│   ├── audio.js        # 双耳立体声 Web Audio ASMR 合成器
│   └── style.css       # 响应式竖屏玻璃拟态样式
└── docs/               # 实机预览截图
```

## 灵感与致谢

本项目为独立重构实现，交互与物理体验受以下 MIT 开源社区项目启发：

- [yangtianxu920-arch/online-squishy-model](https://github.com/yangtianxu920-arch/online-squishy-model)
- [liuhaobin350-afk/crispy-squishy-pro](https://github.com/liuhaobin350-afk/crispy-squishy-pro)
- [benjamindopowlowskif-beep/crunchy-squish-lab](https://github.com/benjamindopowlowskif-beep/crunchy-squish-lab)

## 开源协议

基于 [MIT License](LICENSE) 开源。
