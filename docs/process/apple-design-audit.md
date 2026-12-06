# 厂集 · Apple Design 审计

依据：`apple-design` skill（emilkowalski/skills），原则取自 WWDC《Designing Fluid Interfaces》(2018)、《The Details of UI Typography》(2020)、《Principles of Great Design》(2026)。
范围：`public/` 下全部 CSS 与交互 JS。只提问题，不含改动。

每条格式：**现象 → 依据（原则编号）→ 改法（用你现有的原生 CSS/JS，不引入依赖）**。

---

## 汇总

| # | 级别 | 问题 | 位置 |
| --- | --- | --- | --- |
| A1 | 阻塞 | 全站零 `:active`，点击无即时反馈 | 全部 CSS |
| A2 | 阻塞 | 三个 `prefers-*` 只做了动效一个 | 全部 CSS |
| A3 | 阻塞 | 焦点环在地图上不可见（alpha 20%） | `styles.css:420` |
| A4 | 阻塞 | 地图地名对比度 2.66:1，未达大字 3:1 | `styles.css:409` |
| A5 | 阻塞 | 26 处 9–10.5px 文字，且全 px 布局 | 全部 CSS |
| B1 | 高 | 地球拖拽松手即停，无速度交接与动量 | `map.js:520` |
| B2 | 高 | `flyToCenter` 固定 720ms smoothstep，中断即硬切 | `map.js:450` |
| B3 | 高 | 弹窗无进出动效，`showModal()` 硬出现 | `app.js:691` |
| B4 | 中 | 3.8s 无限涟漪，命中「慢速循环」禁忌 | `globe.css:77` |
| B5 | 中 | 示范光标动 `left/top`，触发 layout | `buyer-demo.css:37` |
| B6 | 低 | Toast 2.9s 后硬消失 | `app.js:61` |
| C1 | 高 | `dialog-header` 不透明 sticky + 1px 硬线 | `styles.css:443` |
| C2 | 中 | 地图浮层全不透明，压在移动的地图上 | `styles.css:328` 等 |
| D1 | 高 | 大字号用正字距（方向反了） | `styles.css:76` 等 |
| D2 | 中 | 18 个字号，6 个只差 0.5px | 全部 CSS |
| D3 | 低 | `text-wrap: balance` 用在列表项标题 | `styles.css:632` |
| D4 | 低 | `font-weight: 650` 非标准值 | 8 处 |
| E1 | 中 | 侧栏七层控件同权堆叠 | `index.html:55-75` |

---

## A. 无障碍（先修这些）

### A1 · 全站没有一个 `:active`

**现象**：`grep -c ":active" public/*.css` 结果为 0。所有按钮、列表项、筛选 chip、地图控件，从按下到结果出现之间，界面完全静止。

**依据**：原则 1「Response — kill latency」——「Respond on pointer-down, not on release. Highlight a button the instant it's pressed. Waiting for `click`/touch-up to show feedback feels dead.」这是整套原则的地基，不是装饰。

**改法**：不要用 `scale(.97)`——那是圆角 App 的手感，和你的硬边印刷系统冲突。用**油墨压深**，更贴「纸上的东西被按下去」：

```css
/* 在 .quiet/.primary/.secondary 之后加 */
.quiet:active, .primary:active, .secondary:active,
.filter:active, .industry-button:active,
.map-breadcrumb button:active, .map-controls button:active,
.close:active, .card-save:active {
  transition: none;          /* 反馈必须零延迟，不能等动画 */
  filter: brightness(.9);
}
/* 列表项：整行压深 + 左侧锈红竖线加粗，复用已有的 inset shadow */
.factory-card:active, .opportunity-card:active,
.region-card:active, .collaborator-card:active {
  transition: none;
  background: var(--paper);
  box-shadow: inset 3px 0 0 var(--rust);
}
/* 地图点位：按下去要缩，因为它是个「物体」不是「纸片」 */
.marker:active, .globe-marker:active .globe-marker-core {
  transform: translate(-50%, -50%) scale(.88);
}
```

注意 `.marker` 已经有 `transform: translate(-50%, -50%)`，`:active` 必须带上位移，否则会跳到左上角。

---

### A2 · 只处理了 `prefers-reduced-motion`

**现象**：全站出现 4 处 `prefers-reduced-motion`（`styles.css` 两处、`globe.css`、`buyer-demo.css`），另外两个信号一次都没有。

**依据**：原则 14「Reduced motion & accessibility」明确要求响应**三个独立信号**：`prefers-reduced-motion`、`prefers-reduced-transparency`、`prefers-contrast`。只做第一个是半套。

**改法**：B3 和 C1 落地之后，浮层有了 `backdrop-filter`，这两个查询才有意义。现在先写，等 C1 一起生效：

```css
@media (prefers-reduced-transparency: reduce) {
  .dialog-header, .map-coords, .place-results,
  .street-marker-label, .globe-marker-label {
    background: var(--sheet);
    backdrop-filter: none;
  }
}
@media (prefers-contrast: more) {
  :root { --rule: #9a937f; --rule-soft: #b8b0a0; --ink-3: #4a4740; }
  .dialog-header, .map-coords { background: var(--sheet); border-color: var(--ink-2); }
}
```

`--ink-3` 现在是 `#6f6a5e`，在 `--paper` 上约 4.4:1，卡在 AA 边缘。高对比模式下压到 `#4a4740` 才安全。

---

### A3 · 地图点位的焦点环不可见

**现象**：`styles.css:420`

```css
.marker:hover, .marker.selected, .marker:focus-visible { ... outline: 3px solid #a8401f33; }
```

`#a8401f33` 是锈红 20% 透明度，而 `.marker` 背景就是 `--rust`（`#a8401f`）。**焦点环画在自己同色的底色上，等于没画。**

**依据**：原则 14 的「无障碍（阻塞项）」；WCAG 2.4.11 要求焦点指示与相邻颜色 ≥ 3:1。

**改法**：焦点环要**反色**，并且和选中态区分开。选中用锈红，聚焦用纸白外圈 + 墨色内圈：

```css
.marker:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 2px;
  box-shadow: 0 0 0 4px var(--sheet);   /* 纸色垫层，把环从底图上托起来 */
}
.marker.selected { outline: 2px solid var(--rust); outline-offset: 2px; }
```

同理检查 `.globe-marker:focus-visible { outline: 2px solid #a8401f }`——那是画在 `transparent` 容器上，可见；但它内部 `.globe-marker-core` 是锈红实心，环贴着圆点边缘会被吃掉一半，建议 `outline-offset: 3px`。

---

### A4 · 地图地名对比度 2.66:1（已修正：实为死代码）

**现象**：`styles.css:409`

```css
.map-label.major { font-size: clamp(15px, 1.9vw, 24px); color: #9a937f; }
```

实测：#9a937f 在 #f4efe3 上 = **2.66:1**。24px 衬线属于「大字」，门槛 3:1，未达。

**更正**：执行时发现 `.map-label` 三个规则**没有任何 JS 创建对应元素**（`grep map-label public/*.js` 为空，画布只画了 N/S 两个罗盘字母，没有地名）。所以这是一段死代码，实际界面上不存在这个对比度问题——审计时按 CSS 判读，判断错了。

**仍然改了**：颜色压到 `#6f6a5e`（4.4:1）、`.water` 去掉 `opacity: .7` 改成实色 `#5c6b66`。理由是如果这段样式将来被复活（或者有人照着它写新标签），不该带着一个不合格的对比度出门。**这三条规则本身建议删掉**，留着会继续误导后续维护者。

---

### A5 · 26 处 9–10.5px，且全 px 布局不响应系统字号

**现象**：小于 11px 的字号共 26 处：9px×1、9.5px×4、10px×11、10.5px×10。分布在地图坐标条、`.facts dt`、`.card-meta`、`.tag`、`.dialog-header`、`.message strong`、`.record-top`、leaflet attribution。全部 `px`，没有一处 `rem`。

**依据**：原则 15「Typography」——「Respect the user's text-size setting (Dynamic Type). Scale layout *with* the text — spacing in `rem`/`em`, not fixed px — so a larger font doesn't break the layout.」现在是：用户把浏览器默认字号调到 20px，这些字**纹丝不动**，只有 `body` 会变大，然后撑破布局。

**改法**：两步，第二步可以缓。

1. 把承载**信息**的那几个提上来：`.facts dt` 9.5→11、`.card-meta` 10.5→11、`.record-top` 10.5→11、`.tag` 10→10.5（它是标签，可以小，但 10px 中文几乎糊成一团）。装饰性的（坐标条、attribution、`.message strong` 的英文小标）保持小，那是刻意的。
2. 根字号改 `rem`：`:root { font-size: 100% }`，然后把 `font-size: 12.5px` 这类换成 `font-size: .78rem`。这条工作量大，但它是「专业产品」和「静态网页」的分界之一。

---

## B. 动效与手感

### B1 · 地球拖拽松手即停（最值得改的一条）

**现象**：`map.js:520-525`

```js
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  map.addEventListener(event, pointer => {
    pointers.delete(pointer.pointerId);
    if (!pointers.size) map.classList.remove('dragging');
  });
}
```

拖拽时 `pointermove` 1:1 跟手（这条做对了，原则 2 达标）。但**松手的瞬间地图直接静止**——没有任何速度延续。

**依据**：原则 5「Velocity handoff」——「the animation must continue at the finger's exact velocity, so there's no visible seam between dragging and animating. **This is the detail that most separates "fluid" from "fine."**」原则 6「Momentum projection」——「Take a small input and make a big output.」

这就是「像网页」和「像 App」的分界线。现在你拖得快、松手，地球纹丝不动，大脑立刻判定这是张图片。

**改法**：不需要引入库。三步，纯 rAF：

```js
// 1. pointermove 里顺便记速度（保留最近 ~100ms）
const samples = [];                       // { lon, lat, t }
function recordVelocity() {
  const t = performance.now();
  samples.push({ lon: camera.lon, lat: camera.lat, t });
  while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
}

// 2. 松手时算速度（度/毫秒），用最近两点，别用整段
function releaseVelocity() {
  if (samples.length < 2) return null;
  const a = samples[0], b = samples.at(-1);
  const dt = b.t - a.t;
  if (dt < 8) return null;                // 太短的采样不可信
  return { lon: (b.lon - a.lon) / dt, lat: (b.lat - a.lat) / dt };
}

// 3. 指数衰减继续滑。decelerationRate 0.998 是 Apple 的滚动常数
function glide(v) {
  let { lon: vLon, lat: vLat } = v;
  let last = performance.now();
  const step = now => {
    const dt = Math.min(now - last, 32);  // 切后台回来别一次跳很远
    last = now;
    vLon *= 0.998 ** dt;
    vLat *= 0.998 ** dt;
    if (Math.abs(vLon) < 1e-6 && Math.abs(vLat) < 1e-6) return;
    camera.lon = wrap(camera.lon + vLon * dt);
    camera.lat = clamp(camera.lat + vLat * dt, minLatitude, maxLatitude);
    paint();
    frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
```

接到现有的 `pointerup` 里：`const v = releaseVelocity(); if (v && !reducedMotion) glide(v);`

两个必须注意的点：

- **`reducedMotion` 时不滑**（原则 14）。变量在 `map.js` 里已有。
- **纬向撞到 `minLatitude`/`maxLatitude` 边界时要立刻停**，否则会贴着边持续抖动。在 `clamp` 之后加一句：`if (camera.lat === minLatitude || camera.lat === maxLatitude) vLat = 0;`

---

### B2 · `flyToCenter` 固定 720ms，中断即硬切

**现象**：`map.js:450-462`

```js
const progress = clamp((now - transition.started) / 720, 0, 1);
const eased = progress * progress * (3 - 2 * progress);   // smoothstep
```

固定时长 + 固定缓动。`pointerdown`（`map.js:490`）和 `zoom()`（`map.js:476`）里都写了 `transition = undefined` ——**中断做了，但方式是直接砍掉**，没有速度混合。

**依据**：原则 3「Interruptibility — the single most important principle」——「Always animate from the *presentation* (current) value... Avoid CSS transitions and `@keyframes` for anything gesture-driven — they can't be smoothly grabbed and reversed mid-flight.」原则 4「Behavior over animation」——「A pre-scripted, fixed-duration animation can't respond to new input.」

**改法**：smoothstep 换成临界阻尼弹簧（`damping 1.0, response 0.4`，对应 skill 的「Move / reposition」行）。用半隐式欧拉，20 行：

```js
// 临界阻尼弹簧，无过冲。response 秒 → 角频率
function spring(from, to, response = .4) {
  const w = 2 * Math.PI / response;
  let x = from, v = 0, last = performance.now();
  return {
    step(now) {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const a = -w * w * (x - to) - 2 * w * v;
      v += a * dt; x += v * dt;
      return { x, done: Math.abs(x - to) < 1e-4 && Math.abs(v) < 1e-3 };
    },
    velocity: () => v,
  };
}
```

`lat`/`lon`/`zoom` 三个轴各跑一个（原则 3：「Decompose 2D motion into independent X and Y springs」）。被打断时不要 `transition = undefined` 就完事，而是把当前 `velocity()` 作为新弹簧的初速传下去——这样从「飞行中」切到「拖拽」，地球不会顿一下。

**如果嫌重**：至少把 720ms 改成「距离越近越快」，`duration = clamp(Math.hypot(dLat, dLon) * 12, 320, 900)`。固定时长对短距离显得拖沓、对长距离显得仓促，这本身就是「说不出来哪里不对」的来源。

---

### B3 · 弹窗硬出现

**现象**：`app.js:691` `if (!dialog.open) dialog.showModal();`。没有 `@starting-style`，没有 `allow-discrete`，抽屉从右侧「瞬间出现」。`::backdrop` 的 `#1f1d1666` 也是瞬间铺上。

**依据**：原则 7「Spatial consistency」——「If something disappears one way, we expect it to emerge from where it came.」原则 12「Materialize, don't just fade」——「For glass/blur surfaces, animate blur radius and scale together on enter/exit, so the surface reads as a real material arriving rather than a plain opacity fade.」

现在进出都是「无」，对称，但没有给出「它从右边来」的空间线索。抽屉这种从侧边进入的容器，用户需要知道它从哪边来的，否则关闭时不知道该往哪边找。

**改法**：纯 CSS，原生 `<dialog>` 就支持：

```css
.dialog {
  transition: opacity 180ms ease-out, translate 260ms ease-out,
              display 260ms allow-discrete, overlay 260ms allow-discrete;
  opacity: 0;
  translate: 24px 0;                 /* 抽屉从右侧滑入 24px，不整屏推 */
}
.dialog[open] { opacity: 1; translate: 0 0; }

@starting-style {
  .dialog[open] { opacity: 0; translate: 24px 0; }
}

.dialog::backdrop { transition: opacity 180ms ease-out, display 180ms allow-discrete, overlay 180ms allow-discrete; opacity: 0; }
.dialog[open]::backdrop { opacity: 1; }
@starting-style { .dialog[open]::backdrop { opacity: 0; } }

@media (prefers-reduced-motion: reduce) {
  .dialog, .dialog::backdrop { transition-duration: 1ms; translate: none; }
}
```

注意三件事：
- **进场 `ease-out`**（原则 1 的反例正是「enter 动画用了 `ease-in`」）。你的 `vt-fade-out` 用 `ease-in` 是对的（那是退出），`vt-fade-in` 用 `ease-out` 也对。这个别搞混。
- 位移只给 24px，不是整屏。整屏推入会让背景一起动，读起来像页面跳转而不是浮层。
- `display`/`overlay` 的 `allow-discrete` 是让关闭动画能跑完的必要条件，漏了就只有进场。

---

### B4 · 3.8s 无限涟漪，命中明确的禁忌

**现象**：`globe.css:77`

```css
animation: globe-ripple 3.8s ease-out infinite;
```

**依据**：原则 14 逐字点名——「avoid full-viewport moving backgrounds, **slow looping oscillations (near 0.2 Hz / one cycle per 5s)**」。3.8s 一个循环 = 0.26 Hz，正落在这个区间。而且这是**多个点位同时呼吸**，在地图上形成持续的、与用户操作无关的视觉噪声。

**改法**：改成「进入时播一次」，把「这里有东西」的信息交付完就停：

```css
.globe-marker--region.globe-marker--labeled .globe-marker-core::after {
  animation: globe-ripple 900ms ease-out 1 both;
}
```

或者只在选中时播。无限循环的动效只该用在「正在发生的事」上（加载、录音、直播），不用在「一直存在的东西」上。

---

### B5 · 示范光标动 `left/top`

**现象**：`buyer-demo.css:37` `transition: left 388ms ease, top 388ms ease;`

两个问题叠在一起：`left`/`top` 触发 layout（每帧重排），`ease` 用在位移上应该 `ease-out`。

**依据**：原则 11「Frame-level smoothness」——「Animate only compositor-friendly properties — `transform` and `opacity`」。原则 1 的缓动方向。

**改法**：

```css
.rehearsal-pointer {
  left: 0; top: 0;                       /* 固定在原点 */
  transform: translate(calc(var(--px) - 3px), calc(var(--py) - 3px));
  transition: transform 388ms ease-out;
}
```

JS 里改成写 `style.setProperty('--px', x + 'px')`。`buyer-demo.js` 里那几处 `left`/`top` 赋值一并换掉。

顺带：388ms 对「指针移动」偏慢。演示用的假光标要**略快于人眼预期**才显得自然，320ms 更合适。

---

### B6 · Toast 硬消失

**现象**：`app.js:61` `toastTimer = setTimeout(() => { notice.hidden = true; }, 2900);`

出现和消失都是瞬时的。

**依据**：原则 1 的「Feedback must be continuous」，原则 12「Materialize, don't just fade」。

**改法**：进 120ms / 出 160ms，用 `@starting-style` + `transition-behavior: allow-discrete`，或者最简单的：加个 `.is-leaving` 类，`transitionend` 后再 `hidden`。2900ms 也建议延到 4000ms——12.5px 中文一行约 20 字，2.9 秒读不完（原则 16.6「Simplicity — 让用户读完」）。

---

## C. 材质与层级

### C1 · `dialog-header` 是不透明 sticky + 1px 硬线

**现象**：`styles.css:443-451`

```css
.dialog-header {
  position: sticky; top: 0;
  background: var(--sheet-2);
  border-bottom: 1px solid var(--rule);
}
```

**依据**：原则 12 逐字给了替代方案——「**Scroll edge effects, not hard dividers.** Instead of a 1px border under a sticky header, fade a small blur/gradient mask where content meets floating chrome — only where floating UI actually overlaps content.」

这是最能一眼看出「这个界面被人认真调过」的细节，也是最容易改的。

**改法**：

```css
.dialog-header {
  position: sticky; top: 0; z-index: 1;
  background: color-mix(in srgb, var(--sheet-2) 82%, transparent);
  backdrop-filter: blur(12px) saturate(120%);
  border-bottom: 0;
  /* 用一条渐隐的墨线代替硬线：只有内容真的滑到下面时才出现 */
  box-shadow: 0 1px 0 color-mix(in srgb, var(--rule) 60%, transparent);
}
```

如果坚持要那条线（印刷档案的语汇），那就保留 `border-bottom`，但把背景改成半透明 + `backdrop-filter`，让内容从线下面**透出来**——线还在，但不再是「一堵墙」。

`color-mix()` 在你的目标浏览器里应该都支持了；保险起见可以写 `rgba(245, 240, 225, .82)` 兜底。

---

### C2 · 地图浮层全不透明

**现象**：`.map-coords`（`styles.css:328`）、`.map-breadcrumb button`（372）、`.map-controls`（383）、`.place-results`（355）全部 `background: var(--sheet)` 实色。它们压在一张会动的地图上。

**依据**：原则 12——「Build nav/toolbars/sheets as **translucent layers** with content scrolling underneath — not opaque bars that consume a fixed strip.」以及「**Material weight encodes hierarchy**」。

现在地图在动、浮层是死的一块，层级读不出来——用户分不清「这是地图的一部分」还是「这是浮在上面的工具」。

**改法**：这批浮层改成 88% 纸色 + 模糊。对你这套「制图仪器」的气质其实是**加分**——半透明纸压在图上，就是描图纸的感觉：

```css
.map-coords, .map-breadcrumb button, .map-controls,
.place-results, .geo-search form {
  background: rgba(251, 247, 236, .88);
  backdrop-filter: blur(8px) saturate(110%);
}
```

一个陷阱，原则 12 明确警告：**「Never stack a light translucent surface on another」**。`.place-results` 是 `.geo-search form` 的下拉，两者会视觉相邻——给下拉层更高的不透明度（`.96`），否则文字会糊。`.map-coords` 和 `.map-breadcrumb` 在地图的两个角，不重叠，安全。

---

## D. 排版

### D1 · 大字号用了正字距（方向反了）

**现象**：`letter-spacing` 全部是正的，且**字号越大给得越正**：

| 位置 | 字号 | 字距 |
| --- | --- | --- |
| `.brand` | 21px | `+.06em` |
| `.sidebar-heading h1` | 20–26px | `+.02em` |
| `.dialog-body h2` | 22px | `+.01em` |
| `.list-head h2` | 14px | `+.04em` |
| `.card-title` | 14.5px | `+.01em` |

**依据**：原则 15 逐字命中——「**Tracking is size-specific — never one value for all sizes.** Large display text wants *negative* tracking (letters read too far apart as they grow); small text wants slightly *positive* tracking for legibility. **A fixed `letter-spacing` is wrong somewhere.** Tighten headings, leave body near `0`.」

这正是「AI 味」残留里最具体的一条：**正字距 + 宋体 = 年鉴封面**。年鉴是印刷品，字距拉开来对齐栏宽；产品界面不是。你之前把 Inter 的负字距去掉之后，反过来给标题加上了正字距，方向错了。

**改法**：字号越大越负，小字微正：

```css
.brand            { letter-spacing: -.01em; }  /* 21px 宋体，收紧 */
.sidebar-heading h1 { letter-spacing: -.015em; } /* 20–26px */
.dialog-body h2   { letter-spacing: -.01em; }
.list-head h2     { letter-spacing: 0; }
.card-title       { letter-spacing: 0; }
```

**保留例外**：`.map-label.major` 的 `+.12em` 和 `.map-label.water` 的 `+.14em` 是**制图惯例**，地图上的地名本来就要拉开字距（这是真实地图的语汇，不是装饰），别动。`.dialog-header` 的 `+.12em` 全大写英文小标同理，也保留。

区分标准：**「大写的、制图/档案语汇的」保留正字距；「中文标题、正文」收紧。**

---

### D2 · 18 个字号，6 个只差 0.5px

**现象**：全站 18 个不同字号：9 / 9.5 / 10 / 10.5 / 11 / 11.5 / 12 / 12.5 / 13 / 13.5 / 14 / 14.5 / 15 / 16 / 17 / 18 / 21 / 22。

其中 9→13 这五个区间，每一步只差 0.5px。**0.5px 在这个尺度上低于人眼的分辨阈值**——用户看到的不是「六级层次」，是一片分不出差别的小字。

**依据**：原则 16.7「Craft」——「**Nothing is random — every spacing, timing, and alignment value is a deliberate choice you can defend.**」原则 15——「Build hierarchy from weight + size + leading **as a set**, not size alone.」

**改法**：收敛到 6 级，步进至少 1.5px：

```
10.5（装饰/等宽小标） → 12（元信息） → 13（正文） → 15（条目标题） → 21（区块标题） → 26（页标题）
```

18 → 6 级。这不是「少即是多」的美学主张，是**可辩护性**：每一级都要能说出它比上一级高多少、为什么。

具体映射：`11/11.5/12/12.5` → `12`；`13/13.5/14` → `13`；`14.5/15` → `15`。

---

### D3 · `text-wrap: balance` 用在列表项

**现象**：`styles.css:632-636` 把 `.card-title`、`.opportunity-card strong` 一起放进 `balance` 组。

**依据**：`balance` 的语义是「让几行等长」，适合 2–3 行的展示性标题（`h1`、弹窗大标题）。用在**列表里**，每张卡片的标题断行位置各不相同，纵向扫视时右边缘参差不齐——反而制造噪声。原则 16.6 的「clear：用层级让最重要的东西最明显」，这里层级被破坏了。

**改法**：

```css
h1, h2, h3, .dialog-body h2, .match-form label { text-wrap: balance; }
.card-title, .opportunity-card strong { text-wrap: pretty; }
```

---

### D4 · `font-weight: 650` 非标准

**现象**：8 处 `font-weight: 650`（`.facts dd`、`.draft label`、`.form-field`、`.collaborator-city`、`.match-disclosure summary`、`.visit-open`、`.visit-history summary`、`.rehearsal-step [data-label]`、`.messages-visit-header span`）。

**依据**：PingFang SC 只有 Regular(400)/Medium(500)/Semibold(600)/Bold(700)。`font-synthesis: none` 已设（`styles.css:26`），所以 650 会被浏览器**吸附到最近的可用字重**——但吸附规则没规定，Chrome 可能给 600、Safari 可能给 700。**同一份 CSS 在两家浏览器上字重不同**，这违反原则 16.7 的可辩护性。

**改法**：全部改成 600。如果想要「比 semibold 轻一点」的效果，用 `letter-spacing: -.005em` 微调，别用不存在的字重。

---

## E. 结构

### E1 · 侧栏七层控件同权堆叠

**现象**：`index.html:55-75` 的 `#directory-controls` 里依次是：搜索框 → 分类菜单 → 行业选择器 → 筛选 chips → `#company-scope` → `#talent-market`。加上 `#outsourcing-filters`，最多七个控件，全在 320–390px 宽、11–12.5px 字号里。

**依据**：原则 16.6「Simplicity — not minimalism」——「**Show the common path first, advanced options one level deeper.**」以及「Strip the unnecessary so the core purpose shines; burying everything in one place looks minimal but isn't simple.」

现在七个控件**视觉权重几乎相同**（都是 1px 边、11-12px 字、小圆角 0），用户每次都要重新扫一遍才知道该点哪个。

**改法**（选一个，不要都做）：

- **A**：行业选择器 + 筛选 chips 合并成一个 `details`，收起时只显示「当前筛选：全部 · 42 家」。省 2 层。
- **B**：`#company-scope` 和 `#talent-market` 是**有状态时才出现**的（`hidden`），把它们做成搜索框下方一条**状态条**（像 `.company-scope` 现在的样子，但统一样式、统一位置），而不是各占一行。
- **C**：把「分类菜单」这个 `<details>` 干掉，它的功能和行业选择器重叠。

我倾向 **B + C**：改动小，且直接减少两行高度。

---

## 建议顺序

1. **A1 + A3 + A4**（半天）——按压反馈、焦点环、对比度。这三条是「能不能用」，且改动都在 CSS，零风险。
2. **D1 + D4**（一小时）——字距方向、字重。这两条是「像不像专业产品」里性价比最高的。
3. **C1 + B3**（半天）——sticky 头部材质、弹窗进出。改完截图对比，差异最直观。
4. **B1**（一天）——地球动量。工作量最大，但手感提升最明显，且是路演时唯一能被「摸」到的部分。
5. 其余按需。

A2 依赖 C1/C2 落地后才有意义，跟着一起做。
D2、E1 是结构性的，建议单独一轮，别和上面混在一起改。

---

## 执行记录（2026-12-05）

改动前存档：`~/Projects/_archives/factory-map-demo/factory-map-demo-20261205-132709-preappleaudit.tar.gz`
`npm test` 51/51 通过，控制台无异常。

### 已落地

| # | 做法 | 落点 |
| --- | --- | --- |
| A1 | 14 组 `:active`，实心按钮压深一档、纸面按钮落到 `--paper`、列表项左缘竖线 2px→3px、点位 `scale(.9)` | `styles.css` 末尾（**必须放末尾**，见下） |
| A2 | `prefers-reduced-transparency` + `prefers-contrast: more` 两组查询 | `styles.css` |
| A3 | `.marker:focus-visible` 改墨色环 + 纸色垫层；`.globe-marker` 焦点环移到圆点上 | `styles.css` / `globe.css` |
| A4 | 颜色压深（但三条规则本身是死代码，建议删除） | `styles.css` |
| A5 | 26 处 9–10.5px 提到 10.5px；字号阶梯 18 级 → 6 级（10.5/12/13/15/18/21） | 全部 CSS |
| B1 | 100ms 位置采样 → 松手算速度 → 指数衰减滑行，`0.99`/ms，上限 0.25 度/ms，撞南北边界立刻收速 | `map.js` |
| B2 | 720ms smoothstep 换成临界阻尼弹簧，lat/lon/zoom 三轴独立；zoom 在对数空间 | `map.js` |
| B3 | `<dialog>` 用 `@starting-style` + `allow-discrete` 做进出；抽屉从右 32px、居中弹窗从下 12px | `styles.css` |
| B4 | `globe-ripple` 无限循环 → 900ms 播一次 | `globe.css` |
| B5 | 示范光标 `left/top` → `--px/--py` + `transform`，388ms `ease` → 320ms `ease-out` | `buyer-demo.css` / `.js` |
| B6 | Toast 4s + `is-leaving` 淡出；加了 token 防止连点时旧定时器提前隐藏新的 | `app.js` |
| C1 | `.dialog-header` 改 `rgba(245,240,225,.84)` + `blur(12px)`，硬线改投影 | `styles.css` |
| C2 | 坐标条/面包屑/地图控件/地点搜索/搜索结果 全部半透明 + 模糊；下拉层单独给到 .97 | `styles.css` / `globe.css` |
| D1 | 品牌 `+.06em → -.01em`、页标题 `+.02em → -.015em`、弹窗标题 `+.01em → -.01em`、列表标题/条目 `→ 0` | `styles.css` |
| D3 | `.card-title`、`.opportunity-card strong` 从 `balance` 移到 `pretty` | `styles.css` |
| D4 | 9 处 `font-weight: 650` → `600` | 全部 CSS |
| E1 | `#company-scope` 与 `#talent-market` 统一为状态行（锈红左竖线 + 锈红文字），与控件区分开 | `styles.css` |

### 两个执行中才发现的坑

**1. `:active` 的位置决定它生不生效。**
第一版把按压规则放在按钮定义后面（约第 68 行），实测卡片按下时背景仍是 `--sheet-2`（hover 色），竖线还是 2px。原因：`:active` 与 `:hover` 权重大多相等（都是 0,2,0），后出现的胜出，而 hover 规则在 226 行。整块挪到文件末尾后才生效。这是 CSS 层叠的常规陷阱，但只有在浏览器里按住截图才能发现。

**2. 动量衰减常数不能直接抄 0.998。**
Apple 的 `decelerationRate = 0.998`/毫秒是给**无限滚动的列表**用的，落点约等于 `v × 500` 度。地球是个有限球体，套用后会滑五秒，读起来像在漂而不是在转。改成 `0.99`（约 1 秒收住），并把停止阈值从 `1e-7` 放宽到 `1e-5` 度/毫秒——原值在数学上永远到不了，实测 4.8 秒后画布还在变。

另外滑行用真实帧间隔 `raw`，弹簧积分用限幅后的 `step`（≤1/30 秒）：半隐式欧拉在步长过大时会发散，但衰减必须按真实时间走，否则低帧率机器上滑行会被拉长三倍。

### 明确没做

**A5 第二步（全站 px → rem）没有执行。** 字号已收敛到 6 级，但布局里的固定高度（`.topbar-inner` 62px、`.search` 38px、`.map-controls` 34px、卡片 `min-height: 74px`）全是 px。只把 `font-size` 换成 rem 会出现「字变大了、容器没变大」——比现在更糟。正确做法是字号和容器一起改 `em`/`rem`，并逐个尺寸回归，属于独立一轮的工作量，不适合和这一批混在一起。当前状态是「字号体系干净但不响应系统字号设置」，属于已知取舍。
