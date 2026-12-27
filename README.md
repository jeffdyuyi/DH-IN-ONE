# 匕首心&爽博朋克in one (DH-IN-ONE)

[![GPL-3.0 License](https://img.shields.io/badge/License-GPL%203.0-blue.svg)](https://opensource.org/licenses/GPL-3.0)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.2.4-black)](https://nextjs.org/)
[![Pure Client](https://img.shields.io/badge/Client--Side-Static%20Export-success)](https://github.com/jeffdyuyi/DH-IN-ONE)

> **匕首心&爽博朋克in one (DH-IN-ONE)** 是专为 TRPG 规则《匕首之心 (Daggerheart)》与赛博朋克扩展模组《爽博朋克》打造的免费开源一体化跑团工具箱。
> 集成**爽博朋克赛博车卡器**、**卡牌工坊 V4.2（含官方 d60 灵感抽取器）**、**战役模组文档编辑器**以及**本地公共卡牌库中枢**。

---

**[打开在线工坊](https://jeffdyuyi.github.io/DH-IN-ONE/workshop/)** · [角色车卡器](https://jeffdyuyi.github.io/DH-IN-ONE/character/) · [战役编辑器](https://jeffdyuyi.github.io/DH-IN-ONE/campaign/)

## 卡牌工坊 V4.2 版本说明

### 2026-12-27 · 可选图像与自定义卡背

- **给正文腾出空间**。在「卡牌用途」下分别勾选「插画」「分类图标」「装饰卡背」。关闭插画或图标后，文字自动利用空出的空间。取消勾选会保留素材和排版参数，点击「移除」才会清除对应图片。
- **制作卡背**。新卡默认以卡牌类型名称作为背面。展开「主题、插画、印刷尺寸与排版预设」，选择「上传装饰卡背」。等比裁剪可拖动取景，整图拉伸会保留画面边缘，但可能改变图案比例。
- **选择画质**。卡背默认按 95% 质量编码为 WebP，长边最多 3000 像素。质量调到 100% 时使用 PNG 无损编码，仍受输出尺寸限制。印刷前请检查裁剪后的像素尺寸。
- **安排双面内容**。关闭装饰卡背后，双面拼版会跳过该卡的统一背图。若有规则续文，仍会印在对应背面。旧卡沿用原有显示方式，无需批量转换。

### 制作电子卡或印刷卡

- **电子卡牌**默认随正文增高，保持字号。超过 4800 像素时优先尝试把后续内容放到背面。也可选择「优先双面」或「保持单面」。自动续页时正反面打包下载，单面仍过长时再分段。
- **实体印刷**默认使用 63 × 88 毫米。选择「实体印刷」后，工坊会调整留白和字号。空间仍不足时，请检查背面或按提示调整内容。两种用途分别保留排版设置。
- **本地图片**支持 PNG、JPEG 和 WebP，单张原图上限 10 MB、4000 万像素。拖动取景、调节缩放与质量后点击「应用图片」。图片处理在浏览器中完成，无需绘图 API。背面已有规则时，规则优先于装饰卡背。

### 批量制卡和打印

1. 从工坊卡牌库进入「批量制卡与卡组」，带入已有卡牌或导入 JSON、工坊 PNG、CSV、TSV、Markdown 表格。
2. 检查暂存区的差异。完全重复的内容默认跳过，同 ID 不同内容需明确选择覆盖、另存或跳过。保存卡组只记录引用、顺序和组内样式，修改卡牌内容需要另行确认入库。
3. 选择 JSON、PNG 压缩包、车卡器卡包、FVTT 或 A4 拼版。印刷时按装订方向选择长边或短边翻转，核对正反面，再选择「打印 / 另存为 PDF」。建议按 100% 实际尺寸先试印一页。

### 旧卡与备份

- V3 旧卡默认保留原排版。可先对比再升级，升级排版与保存入库分开操作。修复了线索卡的装饰元素误触发溢出检查、正文包含数据分隔符时 PNG 回读失败的问题。
- 首次打开只读取旧库，首次成功写入后使用 IndexedDB 保存卡牌并复用相同图片。工坊会分别提示本地保存和公共库同步状态。爽博朋克角色快速保存失败时不再提示成功。
- **清理浏览器数据、切换设备或站点前，请导出卡牌 JSON 备份。** 下载的工坊 PNG 内含可编辑数据，截图、剪贴板图片和经第三方压缩的图片不保证能恢复。卡牌 JSON 不包含卡组管理记录。

## 🌟 核心功能模块

1. **⚡ 爽博朋克赛博车卡器 (`/character`)**
   - **5 大身体义体插槽**：头部神经、胸腔核心、左右机械臂、下肢腿部。
   - **赛博神经压力与超载系统**：精准跟踪压力 (Stress)、过载阈值 (Overload) 与非法改造 (Illegal Mods)。
   - **独家「霓虹隧道」配色与 A4 打印**：暗黑电光霓虹 UI，支持一键切换「浅色/无墨水打印预览」，直接导出 A4 竖版战术档案。
   - **跨画风战利品直装**：官方奇幻战利品与消耗品直接编译装配入赛博身体槽位。

2. **🎲 卡牌工坊 V4.2 & 官方 d60 灵感抽取器 (`/workshop`)**
   - 支持 32 种卡牌类别自定义设计与可视化实时预览。
   - 内置 **官方 60 种战利品 & 60 种消耗品 d60 抽取器**，支持一键掷骰、一键复制与一键套用为卡牌草稿。
   - 一键同步到本地公共卡牌库，支持导出标准卡包。

3. **📜 战役模组文档编辑器 (`/campaign`)**
   - 专为跑团主持人和创作者设计的章节排版引擎。
   - **公共库卡牌一键插入**：直接从公共库挑选敌人、环境、战利品与赛博装备嵌入章节卡片。
   - 支持导出标准 Markdown 格式文档，内置 DPCGL 社区游戏许可合规免责声明。

4. **🗄️ 公共本地卡牌库中枢 (`/vault`)**
   - 基于浏览器 IndexedDB 纯本地离线存储，数据永不上传云端，隐私安全。
   - 预置 120 张官方核心战利品与消耗品种子卡。
   - 支持全库分类检索、卡包导入与全量数据备份导出。

---

## 🤝 致谢与开源声明 (Credits & Acknowledgements)

本项目遵循 **[GPL-3.0 开源许可证](https://opensource.org/licenses/GPL-3.0)** 进行二次开发与衍生。在开发过程中深度参考并继承了开源社区优秀创作者的代码架构与成果，在此致以最崇高的敬意：

* **原版车卡器核心架构与贡献团队**：基于 [RidRisR/DaggerHeart-CharacterSheet](https://github.com/RidRisR/DaggerHeart-CharacterSheet) 衍生重构。感谢原项目开发与翻译校对团队的杰出贡献：
  * [▲ RidRisR](https://github.com/RidRisR) (原项目发起人 & 主要开发者)
  * [▣ PolearmMaster](https://github.com/PolearmMaster) (翻译及校对)
  * [▣ 末楔](https://github.com/CissyOliviaCat) (翻译及校对)
  * [▣ 里予](https://github.com/LiyuNodream) (翻译及校对)
  * [▣ 一得](https://github.com/Milkyomeda) (翻译及校对)
  * 原项目在线主页：[https://dhsheet.site/](https://dhsheet.site/)
* **爽博朋克战役框架作者**：**不咕鸟（哈基米德）**
  * 欢迎直接联系或者加群讨论模组、规则以及造轮子、修 BUG。
  * 联系方式：`13308009593`
  * 不咕鸟创作交流群：`261751459`
  * 成都秘密基地 TRPG 俱乐部群：`691707475`
  * 成都秘密基地 TRPG 俱乐部网址：[nogubird.top](http://nogubird.top)
  * 为作者加油（爱发电）：[https://ifdian.net/a/nogubird](https://ifdian.net/a/nogubird)
* **官方规则与版权**：Daggerheart 系统参考文档（SRD）及其文本版权归属 Critical Role Productions, LLC. 与 Darrington Press。

---

## 💻 本地运行与部署

本项目为纯前端客户端架构（零服务端依赖），支持离线使用与 GitHub Pages 静态托管：

```bash
# 1. 克隆仓库
git clone https://github.com/jeffdyuyi/DH-IN-ONE.git
cd DH-IN-ONE

# 2. 安装依赖
npm install

# 3. 本地启动开发服务器
npm run dev

# 4. 静态打包（用于部署到 GitHub Pages）
npm run build
```

---

## 📝 许可证

本项目遵循 [GPL-3.0 许可证](https://opensource.org/licenses/GPL-3.0)。
