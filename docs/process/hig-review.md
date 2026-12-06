# Apple HIG 评审：厂集 · 产业地图

> 评审依据：`apple-design-hig` skill，HIG 官方文本 123 篇（developer.apple.com，2025–2026 版）
> 评审对象：`/Users/macbook/Projects/gaoshu/factory-map-demo`，当前 Apple 系统语言版本
> 评审方式：源码静态核对 + 1440×900 / 390×844 实机截图 + CDP 读计算样式 + WCAG 公式实算
> 日期：2026-12-05

---

## Summary

这一版的设计论点已经成立：把界面当成系统自带的工具，而不是一张印刷品。系统字体、中性灰底 + 白色面、连续圆角、阴影分层、唯一强调色，五件事同时做到，界面就不再有"生成感"。它会被记住的地方是顶栏——半透明材质 + 分段控件 + 药丸筛选，这一套读起来像 macOS 而不是像网页。

评级：**Critical issues**。但请把这句话读窄一点——**离 Good 只差两个数字**，不是方向错了。两处失败都是可测量的、单点可修的：地图陆地与海洋的对比度是 **1.07:1**（等于看不见），键盘焦点环是 **1.94:1**（低于 3:1 门槛）。除此之外，剩下的都是"同一套语言里有几个词用错了"级别的内部不一致，不是审美问题。

---

## Critical

### C1 · 地图的陆地与海洋无法分辨（1.07:1）

**What.** 默认视图不是 canvas 地球，是 Leaflet 街区底图（`#street-map` 可见、`#basemap` 的 CSS 尺寸是 0×0）。所以问题出在 `public/street-map.css` 第 13 行的瓦片滤镜，不是 `map.js` 的调色板：

```css
.street-surface .leaflet-tile-pane { filter: saturate(.28) contrast(.96) brightness(1.03); }
```

`saturate(.28)` 把 OSM 海陆的色相差抹平了，`contrast(.96)` 又主动压了一点明度差，两步叠加后世界视图下陆地与海洋只剩 **1.07:1**。截图里北美东岸、非洲西岸、马来群岛全都糊成一片，整块地图读作一张灰纸。

**Why.** `accessibility.md › Vision`：图形对象需要足够对比才能被辨识，文字表格之外的部分同样适用；`color.md › Inclusive color`："Avoid using colors that make it hard to perceive content in your app … insufficient contrast can cause icons and text to blend with the background and make content hard to read."

**Fix.** 关键认识：**「低饱和」不等于「低对比」**。保住去饱和（别让 OSM 的绿地道路抢走注意力），同时把对比补回来——这两件事可以同时做：

```css
/* 去饱和用来压色相，对比度用来保住海陆边界，两者不是一回事 */
.street-surface .leaflet-tile-pane { filter: saturate(.34) contrast(1.11) brightness(1.005); }
```

地球视图同理，`contrast(.96)` 的反向补偿：

```css
.industry-map #basemap { filter: saturate(.24) contrast(1.10) brightness(1.01); }
```

---

### C2 · 键盘焦点环 1.94:1，键盘用户看不见自己在哪

**What.** `public/styles.css` 第 58 行：

```css
outline: 3px solid rgba(0, 113, 227, .45);
```

合成到白底是 `#8cbff2`，实测 **1.94:1**；合成到纸色底 `#f5f5f7` 是 **1.87:1**。WCAG 2.2 SC 1.4.11 对焦点指示要求 3:1，当前只有一半多一点。在 26px 的圆形关闭按钮上尤其糟——蓝环和按钮的浅灰底几乎同亮度，看起来像一个装饰描边而不是"你在这里"。

**Why.** `accessibility.md › Vision`："it's important that there's enough contrast between foreground text and icons and background colors"；`focus-and-selection.md` 要求焦点状态必须一眼可辨，不能与 hover / 选中态混淆。

**Fix.** 用不透明强调色，并把偏移量留给底色：

```css
button:focus-visible, a:focus-visible, input:focus-visible,
select:focus-visible, textarea:focus-visible, summary:focus-visible {
  outline: 2px solid var(--rust);   /* #0071e3 对白 4.70:1 */
  outline-offset: 2px;
}
```

如果担心在蓝色按钮上蓝环看不见，加一圈白色内环，而不是降 alpha：

```css
outline: 2px solid var(--rust);
outline-offset: 2px;
box-shadow: 0 0 0 4px #fff;   /* 只在 primary 上补 */
```

---

## Improvements

### I1 · 决定"点不点"的那行字，是全页最淡的字（High）

**What.** `--ink-3` = `#86868b`，对白 **3.62:1**，对纸色 **3.33:1**。它在 `styles.css` 里出现 33 次，在 `messages.css` / `buyer-demo.css` 里还有 5 次，绝大多数是 11–12px，且承载的恰恰是判断依据：

- `.card-meta`（12px）——「顺德 · 乐从 · 商用家具」+「弧背皮质餐椅 · 定制」
- `.opportunity-card` 正文（12px）——「想找熟悉商用家具的中国协作方…」
- `.match-form p` / `.match-disclaimer`（12px）——匹配说明与免责
- `.facts dt`（11px）——规格字段名
- `.dialog-header`（12px）——抽屉标题「厂家主页」

`accessibility.md › Vision` 的表格：≤17pt 一律 4.5:1。11–12px 远在 17pt 之下，3.62 不达标。

**注意这一条有一个正当的辩护**：HIG 同一段写着 "If your app doesn't provide this minimum contrast by default, ensure it at least provides a higher contrast color scheme when the system setting Increase Contrast is turned on." 这个项目**恰好做了**——`@media (prefers-contrast: more)` 把 `--ink-3` 提到 `#48484a`（**9.12:1**）。所以它不是违规，是"把可读性押在系统设置上"。问题是：`prefers-contrast` 默认不开，99% 的人看到的就是 3.62。

**Fix.** 拆成两个角色，而不是把 `--ink-3` 整体调深（那会让所有次要标签一起变重，层级就平了）：

```css
:root {
  --ink-3: #86868b;   /* 保留：装饰性标签、占位符、时间戳 */
  --ink-4: #6e6e73;   /* 新增：12px 及以下的正文与说明，对白 5.07:1 */
}
```

然后只把这四类改到 `--ink-4`：`.card-meta`、`.opportunity-card` 正文、`.match-form p` / `.match-disclaimer`、`.facts dt`、`.dialog-header`。11px 的 `.facts dt` 建议直接提到 12px 再加 `--ink-4`——11px 在 macOS 上已经低于 10pt 的下限余量。

### I2 · 同一件事"被选中"，有三种画法（High）

**What.** CDP 实测（`factories` 视图）：

| 控件 | 类名 | 选中态实测 |
| --- | --- | --- |
| 家具制造 | `.industry-button[aria-pressed]` | 实蓝 `rgb(0,113,227)` + 白字 |
| 全部（市场） | `.category-menu .filter[aria-pressed]` | 浅蓝 `rgba(0,113,227,.1)` + `#0062c4` |
| （规则存在但被覆盖） | `.filter[aria-pressed]` | `--ink` 实黑 + 白字 |

三条规则同时存在于 `styles.css` 的 174 / 231 / 243 行。第 243 行那条实黑的其实**从未生效**——`.category-menu .filter` 权重更高，把它盖掉了。也就是说：一处失效规则 + 一处真实的不一致，都在同一个语义上。

**Why.** `segmented-controls.md › Best practices`："Keep control types consistent within a single segmented control. Don't assign actions to segments in a control that otherwise represents selection state." 反过来同样成立：同一个"选中"语义不该有三种外观。

**Fix.** 删掉第 243 行，把 174 行改成和 231 行同款：

```css
.category-menu .filter[aria-pressed='true'] {
  background: var(--rust);
  color: #fff;
  font-weight: 500;
}
```

### I3 · 地图标记三套外观，无图例，且蓝点和主行动色同色（High）

**What.** 同一个地球、同一个语义（"这里有个东西"），三种画法：

- 找厂家 → 蓝色实心圆 + 白环（`.globe-marker-core`）
- 人才名片 / 找合作者 → 黑色圆 + 白色人像符号
- 外包需求 → 黑色胶囊 + 白色公文包符号

按实体类型区分标记是**对的**，问题在两点。第一，蓝色既是"厂家"这个类型，又是全站唯一强调色（主按钮、导航选中、筛选选中、地图搜索箭头全是它）——`color.md › Best practices` 第一条就是 "Avoid using the same color to mean different things."。第二，三种标记的视觉重量差得太远：厂家视图的地图在"低声说"，人才视图的地图在"喊"，而两者是平级内容。且没有任何图例告诉人"黑色 = 人"。

**Why.** `color.md › Inclusive color`："Avoid relying solely on color to differentiate between objects, indicate interactivity, or communicate essential information … you can use text labels or glyph shapes to identify objects or states."

**Fix.** 一套形状族，类型靠符号编码，不靠颜色和体积：

```css
/* 所有标记统一为 22px 圆，白底 + 1px 边 + 类型符号 */
.globe-marker-core {
  width: 22px; height: 22px;
  background: #fff;
  box-shadow: 0 0 0 1px rgba(0,0,0,.10), var(--shadow-1);
  color: var(--ink-2);           /* 符号用墨色，不用强调蓝 */
}
.globe-marker[data-kind='factory'] .globe-marker-core { /* 厂 */ }
.globe-marker[data-kind='person']  .globe-marker-core { /* 人 */ }
.globe-marker[data-kind='demand']  .globe-marker-core { /* 单 */ }
```

然后把强调蓝留给"当前选中/当前悬停的那一个"——蓝点这时才有信息量。地图左下角加一行 3 项图例（现有 `.map-guide` 位置可复用）。

### I4 · 抽屉固定 880px 高，内容只有 501px，43% 是空的（High）

**What.** 实测：`.drawer` 的 `height: calc(100% - 20px)` → 视口 900 时是 **880px**；`.dialog-body` 内容高 **501px**，底部空白 **379px**。截图里抽屉下半截是完全空白的白板，从标题到「更多资料」只用掉一半。

**Why.** `layout.md › Visual hierarchy`："Group related items to clearly express related information or functions." 一块 379px 的空白不表达任何东西，它只让人怀疑"是不是没加载完"。桌面端还额外违反 `designing-for-macos.md › Best practices` 的 "present more content in fewer nested levels … while maintaining a comfortable information density"。

**Fix.** 让抽屉由内容决定高度，只保留上限：

```css
.drawer {
  height: auto;
  max-height: calc(100% - 20px);
  margin: 10px 10px 10px auto;
}
.dialog-body { max-height: calc(100vh - 140px); overflow-y: auto; }
```

如果希望长内容抽屉仍然贴边（"详情"这类），给不同抽屉两个尺寸类：`.drawer--fit`（auto）与 `.drawer--full`（现有行为），按内容类型选。

### I5 · 移动端三层 chrome，190px 里没有内容（High）

**What.** 390×844 实测：第 1 行品牌（`厂集`），第 2 行 **7 个按钮**（采购清单 / 消息 / 自动演示 / 外包演示 / EN / ＋登记厂家 / ···），第 3 行导航（5 项）。三行合计约 **190px**，占视口 22%。首屏能看到的厂家列表只剩 5 条。

`自动演示`、`外包演示` 是演示辅助功能，不是主任务；它们和"消息"、"登记厂家"挤在同一行，等于把 demo 的入口放在了产品入口旁边。

**Why.** `layout.md › Visual hierarchy`：最重要的内容放在靠近顶部和起始侧——现在顶部被 chrome 占满了。`designing-for-ios.md` 的紧凑宽度指引同样要求首屏留出内容。

**Fix.** 断点 730px 下，把 `自动演示 / 外包演示 / EN` 收进 `···` 溢出菜单，第 2 行只留 `消息 / ＋登记厂家 / ···`；品牌行与导航行合并成一行（品牌在左、导航在右，导航横向滚动）。目标：两行、≤120px。

### I6 · 控件高度三档，且有 4 处低于 macOS 28pt 最小（Medium）

**What.** 实测可见控件：

| 控件 | 实测 | 位置 |
| --- | --- | --- |
| `.industry-button` | 71×**26** | 行业筛选 |
| `.filter` | 138×**32** | 市场筛选 |
| `select` | —×**21** | 地区下拉 |
| `.card-save` | 26×**26** | 列表收藏 |
| `.close` | 26×**26** | 抽屉关闭 |
| `.nav-item` | —×**30** | 顶栏导航 |
| `.map-controls button` | 31×**30** | 地图缩放 |

`accessibility.md › Vision` 的控件尺寸表：macOS 默认 28×28，最小 20×20；iOS 默认 44×44，最小 28×28。

**Fix.** 同一侧栏里两档就够：chip 统一 28px（把 `.industry-button` 的 `padding: 4px 11px` 改到 `6px 12px`），下拉和输入框统一 28px。`.card-save` / `.close` 提到 28×28（心形与 × 的字号不用变，靠 padding 撑）。移动端断点下全部提到 32px 以上。

### I7 · 侧栏标题说了三遍同一件事（Medium）

**What.**
- 找厂家：「产业地图」→「厂家列表」
- 人才名片：「人才名片」→「人才名单」→「海外人才」
- 而「海外人才」与它正上方的下拉 `市场: 海外人才` 完全同义

「产业地图」这个标题还有一个语义错位：右侧地图才是地图，左侧这块是列表。

**Why.** `layout.md › Visual hierarchy`："Align elements to make them easier to scan" 的前提是每一层都在增加信息；重复的层不是层级，是噪音。

**Fix.** 侧栏标题只留一个，并且描述内容而非容器：找厂家 →「厂家列表」，人才名片 →「人才名单」（删掉「海外人才」小标，筛选状态已由下拉表达），外包需求 →「需求列表」（现状正确）。「产业地图」这个词要么留给整个工作区（放 `h1`），要么不用。

### I8 · 头像与姓名不同基线，右侧地点悬空（Medium）

**What.** 人才卡片里，头像（36px 圆）在上，姓名在头像**下方**，而「美国 · 纽约」右对齐在头像的**垂直中间**。结果那一行地点既不对齐姓名，也不对齐上一行的任何东西，读起来像属于上一条。

**Why.** `layout.md › Visual hierarchy`："People assume that aligned items are related to each other."

**Fix.** 改成一行式：`[头像] [姓名 / 描述两行] ...... [地点右对齐]`，地点与姓名同基线（`align-items: baseline` 或地点用 `margin-top: -1.1em` 贴住姓名行）。

### I9 · 没有深色模式（Medium）

**What.** `grep prefers-color-scheme public/*.css` 为空。`prefers-reduced-motion` / `-transparency` / `-contrast` 三件套都做了，唯独缺最常被打开的那一个。

**Why.** `color.md › Best practices`："Make sure all your app's colors work well in light, dark, and increased contrast contexts … If you define a custom color, make sure to supply light and dark variants."

**Fix.** 这不是评审能顺手改的量级——需要一整套暗色令牌（`--paper/--sheet/--ink/--rule/--fill/--shadow` 全部重算），加上地图 canvas 的暗色调色板、Leaflet 瓦片的暗色滤镜。建议单独排期。**在此之前至少做一件事**：加 `<meta name="color-scheme" content="light">`，让表单控件和滚动条不要跟随系统变黑。

### I10 · 「市场」那一行全宽浅蓝条，读起来像按钮（Low）

**What.** 侧栏里「市场 ⋯⋯ 全部地区 ⌄」是一整条 `--rust-pale` 背景的通栏，与上方选中 chip 的浅蓝是同一个色。它既不是按钮也不是选中态，只是一个标签 + 下拉。

**Fix.** 去掉通栏底色，用 `--rule-soft` 分隔线 + 右侧下拉保持原生外观；或者把它降级成和 `.search-area` 同层的普通行。

---

## Craft notes

**强调色被稀释了。** `buttons.md › Best practices`："Keep the number of prominent buttons to one or two per view. Presenting too many prominent buttons increases cognitive load." 首屏同时有 4 处实蓝：导航选中「找厂家」、行业选中「家具制造」、地图搜索的蓝色箭头按钮、顶栏「＋登记厂家」。四个都在喊，就没人被听见。建议把地图搜索里的箭头降级成墨色符号（`color: var(--ink-2)`，`background: transparent`），它本来就在一个白色药丸里，不需要第二层强调。

**圆形只该留给浮动控件。** `.close`（26px 圆）、`.card-save`（心形，圆底）、`.globe-marker-core`（圆）——圆形在这里没有统一含义，只是三种不同的圆。而卡片圆角是 12px、按钮 8px、抽屉 18px，这三档是连续的，很好。建议：圆形只用于"浮在内容之上、不占布局"的控件（关闭、收藏、标记），其余全部用 `--r-s`。

**`--rule` 的克制是对的。** 把分隔线压到 1.32:1（`rgba(60,60,67,.16)`）之后，列表靠填充色和留白分组，这是 `layout.md › Visual hierarchy` 里 "Group related items … you might use negative space, container shapes, or separator lines" 的正面示范。不要再加回来。

**披露三角仍然是系统默认 marker。** 实测 `list-style: disclosure-closed`——语义对，但 Chrome 渲染出来的三角很小、颜色跟文字走，在「▶ 双语洽谈」「▸ 按需求匹配」两处一个深一个蓝，重量不齐。`disclosure-controls.md › Disclosure triangles` 只要求"有描述性标签"（已满足）。若要统一，用 `::marker { content: '' }` + 自绘 6px 三角，展开时 `rotate(90deg)`，与项目里已有的 spring 保持一致。

---

## What works

这几条请在下一轮迭代里保住，它们比任何一条修复都值钱：

- **三件套齐全，且第四件用对了。** `prefers-reduced-motion`（含 View Transitions 的 `animation: none`）、`prefers-reduced-transparency`（把 12 处材质换成实色 + 撤掉 blur）、`prefers-contrast`（`--ink-2/3` 各压深一档、浮层加 1px 实边）。`prefers-contrast` 里 `--ink-3: #48484a` 达到 9.12:1——这正是 HIG 允许"默认不达标但提供增强档"的那条路，做得比多数产品认真。
- **按压态放在文件末尾，并写了原因。** `/* 必须放在文件末尾：:active 与 :hover 的权重大多相等，谁在后面谁生效。*/`——这是踩过坑才写得出来的注释，也解释了为什么 `:active` 这次真的生效了。
- **抽屉的进出是对称的。** `@starting-style` + `transition-behavior: allow-discrete` + `overlay`，位移 32px 而不整屏推。`/* 整屏推会让背景跟着动，读起来像页面跳转而不是浮层 */`——这句话本身就是设计判断。
- **视图切换分两段错开**（80ms 淡出 → 80ms 后 120ms 淡入），而不是交叉叠加。结构不同的两块内容同时半透明确实会糊。
- **顶栏材质。** `rgba(255,255,255,.72)` + `blur(20px)` + 0.5px 下边线，滚动时内容从下面掠过——这是 `materials.md › Standard materials` 在 Web 上最接近的翻译，比实色顶栏高级一档。
- **列表用填充色而非分隔线表达 hover/选中**，行高 68px 留足呼吸，`.factory-card.selected` 用 `--rust-pale` 而不是蓝底白字——选中是"被标记"，不是"被激活"，这个区分做对了。

---

## Platform notes

**桌面（macOS 语境）**
- 键盘全可达：实测 Tab 序列从搜索框开始，依次覆盖筛选、行业、地区、每条卡片的「打开」与「收藏」，无焦点陷阱，`<dialog>` 用 `showModal()` 白送 Esc。
- 缺 `⌘K` 聚焦搜索。`designing-for-macos.md › Best practices`："Handle keyboard shortcuts to help people accelerate actions and use keyboard-only work styles." 全局搜索是这个产品的核心动作，值得一个快捷键（`search-fields.md › Tablet and desktop` 也建议搜索固定在工具栏尾侧）。
- 没有右键上下文菜单。桌面端 `cross-platform.md › Conventions to check` 明确要求 "right-click context menus"。列表项上右键给出「收藏 / 在地图上查看 / 复制联系方式」即可，成本很低。
- 窗口缩放：`max-width: 1050 / 860 / 730` 三档，860 以下导航换行、730 以下上下堆叠。中间档（730–860）导航独占一行是合理的，没有断在半路。

**移动（iOS 语境）**
- 44pt 触控目标：地图缩放 31×30、导航 30、chip 26 都偏小，见 I6。移动断点下至少要 32，理想 36–44。
- 地图高度 `min(38svh, 360px)`、最小 278px，与下方列表的 `max-height: 425px` 搭配得当，一屏能看到地图 + 4 条列表。
- 三层 chrome 见 I5，这是移动端唯一需要结构性改的地方。
- 安全区：`min-height: 100svh` 用了 `svh` 而不是 `vh`，移动浏览器地址栏收起时不会跳——细节到位。

**跨平台（Web 作为框架层）**
- 这个项目是零依赖原生 ES modules + Leaflet，没有框架抽象层。`cross-platform.md` 的词汇表在这里退化成"CSS 自定义属性 = 语义色"，项目已经这么做了（`--ink/--sheet/--rust` 全是按角色命名，不是按外观）。保持这个命名法，暗色模式才有地方落地。
- 唯一需要外部对齐的是 `public/vendor/` 里的 Leaflet：瓦片滤镜（`saturate(.28)`）和自定义 pin 是覆盖在第三方视觉之上的，Leaflet 升级时要重新核一遍。

---

## 执行优先级

如果只改三处，按这个顺序：

1. **C1 地图瓦片滤镜**（`street-map.css` 一行）—— 主内容从"看不见"到"看得见"，收益最大、风险最小。
2. **C2 焦点环改不透明**（`styles.css` 两行）—— 键盘用户从"摸黑"到"有光标"。
3. **I1 拆 `--ink-4`**（`styles.css` 一行 + 5 处引用）—— 决定点击的那行字终于读得清。

其余按 High → Medium 排。I9（暗色模式）单独立项。

---

## 执行记录 · 材质层（2026-12-05 15:00）

用户反馈"太素了，多加点类似毛玻璃等小效果"。这一轮做的不是加装饰，是**补材质层**——HIG 里叫 materials，是"功能层浮在内容层之上"的视觉证据。

### 已修

| 项 | 位置 | 说明 |
| --- | --- | --- |
| C1 地图海陆对比 | `street-map.css` / `globe.css` | 瓦片滤镜 `saturate(.28) contrast(.96)` → `saturate(.34) contrast(1.11)`。关键认识：**去饱和压色相，对比度保边界，两者不是一回事** |
| C2 焦点环 | `styles.css` | `rgba(0,113,227,.45)` → 不透明 `var(--rust)`，1.94:1 → 4.70:1。只动 outline 不动 box-shadow，否则聚焦时按钮的凸起会消失 |
| I2 选中态三种画法 | `styles.css` | 删掉从未生效的 `.filter[aria-pressed]` 实黑规则；两种胶囊统一为同一个蓝色渐变 |
| I4 抽屉满高 | `styles.css` | 显式 `inset: 10px 10px auto auto`。只写 `height: auto` 会被 `<dialog>` 的 UA `inset: 0` 拉伸回满高——改了不生效的经典陷阱 |
| I7 重复标题（部分） | — | 未动，见下方「未做」 |

### 新增材质令牌

```css
--blur: saturate(200%) blur(28px);
--glass / --glass-2 / --glass-3;   /* 三档厚度，参数固定不按位置各调一套 */
--specular: inset 0 1px 0 rgba(255,255,255,.94);
--glass-edge: 0 0 0 .5px rgba(0,0,0,.055), 0 0 0 1px rgba(255,255,255,.55);
--glass-shadow / --lift-1 / --lift-2;
--rust-glass: linear-gradient(to bottom, #1f8bf0, #0071e3 52%, #0069d4);
```

一条经验：**玻璃之所以像玻璃，靠的是上沿那 1px 镜面高光，不是模糊本身**。只加 `backdrop-filter` 不加 `--specular`，得到的是一块磨砂白。

### 铺到了哪些地方

- **顶栏**：28px 模糊 + 200% 饱和 + 上沿高光；滚动后自动长出投影（`animation-timeline: scroll(root block)`，零 JS）
- **地图浮层**（搜索药丸、地球按钮、缩放控件、面包屑、坐标、地点结果、点位标签）：全部换成同一套玻璃 + 镜面线
- **抽屉**：93–96% 白 + `blur(40px)`，暗幕 `saturate(.92) blur(2px)`——背景被"推远一档"而不是"关掉"
- **菜单 / toast / 放置面板**：同款玻璃，toast 用深色玻璃（白高光 18%）
- **控件**：分段控件轨道内凹 + 滑块外凸；主按钮窄渐变（8% 明度差）+ 上沿高光 + 蓝色接触影；次按钮白面微凸 + 发丝边；输入框内凹，聚焦翻白并抬起
- **列表项**：悬停从"变一层灰"改成"浮成一张白卡片"（白面 + 接触影 + 发丝边）；选中另给内描蓝边
- **背景**：三团极淡环境光 + 2.2% 颗粒（`body::before`，`z-index: -1` 落在 body 背景之上、内容之下）
- **微交互**：点位悬停放大 + 蓝色光晕；折叠三角自绘并转 90°；滚动条默认透明、悬停容器才显出

### 陷阱记录

**1. `body::before` 的 z-index 必须是 -1，不能是 0。**
`position: fixed; z-index: 0` 会让颗粒盖住所有文字——它落在 CSS 2.1 绘制顺序的第 6 步（定位元素），而正文在第 5 步（行内内容）。改成 -1 后落在第 2 步，正好在 body 背景之上、内容之下。

**2. 按压态必须同时清掉投影。**
有立体感之后，`:active` 只换背景色会让按钮看起来"没被按下"——投影还在，仍然浮着。`:active` 块里补 `box-shadow: inset 0 1px 2px` 才真的按下去。

**3. 滚动驱动动画在固定视口里是死代码。**
`.workspace` 高度是 `clamp(520px, calc(100svh - 92px), 1020px)`，整页高度恰好等于视口，**永远不滚动**。实测 1440×900 与 1440×600 下 `scrollY` 恒为 0，阴影不变；换到 1440×460 才滚动，阴影从 `.10` 变 `.17`，机制正确。保留是因为矮窗口（分屏、小笔记本）会触发，且成本为零。

**4. `prefers-reduced-transparency` 必须跟着材质一起长大。**
新增的每一块玻璃都要在这块登记，否则开着"减弱透明度"的人会看到一半实色一半模糊——比全模糊更糟。同时玻璃的"白边 + 淡黑"在实色下失去意义，要换成一根实线。

### 未做

- **I1 `--ink-4`**：正文 3.62:1 的问题仍在。这一轮只动了视觉材质，没动文字层级。
- **I3 标记统一**：地图上仍是三套标记（蓝点 / 黑圆 / 黑胶囊）。蓝色既是"厂家类型"又是"主行动色"，仍然撞色。
- **I5 移动端三层 chrome**：品牌行 + 7 个按钮行 + 导航行，约 175px。`自动演示 / 外包演示` 是演示入口，不确定是否要收进溢出菜单。
- **I6 控件尺寸**：`card-save` 26×26、`select` 22px 仍低于 macOS 28pt。
- **I8 头像与姓名基线**：人才卡片里地点仍浮在头像垂直居中处。
- **I9 深色模式**：需要整套暗色令牌 + canvas 暗色调色板 + Leaflet 瓦片滤镜，独立一轮。

### 验证

`npm test` 51/51，控制台无异常。`prefers-reduced-transparency: reduce` 下顶栏与地图控件实测为 `rgb(255,255,255)` + `backdrop-filter: none`；`prefers-contrast: more` 下 `--ink-3` 实测 `#48484a`。

备份：`~/Projects/_archives/factory-map-demo/factory-map-demo-20261205-150614-materials.tar.gz`

