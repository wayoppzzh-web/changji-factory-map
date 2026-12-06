# 厂集 Demo 技术说明

## 系统架构

浏览器运行单页界面，向本机 Node.js 服务请求 JSON。同一个服务提供 HTML、CSS、JavaScript、商品图片和 MP4。没有前端构建步骤。

~~~text
浏览器界面 → 本机 HTTP API → 模拟种子数据
                           → 本地状态 JSON
                           → 固定翻译样例、规则回复和预置 MP4
~~~

默认街区地图使用 Leaflet 渲染在线路网，当前视野可用于筛选模拟业务点位。地点索引和直线距离计算在浏览器运行。路线按钮把选中记录的坐标交给 Google Maps，设备定位需要浏览器授权。地球视图使用本地地理轮廓和地形纹理，支持旋转与省市下钻。企业和个人可在街区地图上选点。只填写地址时使用所选城市或片区的参考坐标。界面与示例支持中英切换，语言偏好保存在浏览器。编辑、收藏和聊天调用各自的 API，单进程服务先写临时文件再替换本地状态文件。

## 模块划分

| 模块 | 文件 | 职责 |
| --- | --- | --- |
| 浏览与地图 | `public/index.html`、`public/styles.css`、`public/street-map.js`、`public/map.js`、`public/geo-search.js` | 街区地图、视野筛选、地标、距离、地球聚合和下钻 |
| 中英切换 | `public/i18n.js`、`demo-data.js` | 界面词条、种子数据译名与语言偏好 |
| 合作线索 | `public/collaboration-match.js`、`public/collaboration-summary.js` | 浏览器根据已有模拟资料提取可聊的方向、候选和问题。数量、交期、接单意愿由用户联系确认。 |
| 厂家、外包与个人 | `public/app.js`、`demo-data.js`、`server.js` | 筛选、收藏、公司主页、资料编辑，以及企业升级和企业出海外包发布 |
| 引用式聊天 | `public/app.js`、`server.js` | 引用厂家产品图、文字简介或个人简介，保存消息和样例回复 |
| 视频样片 | `public/images/promo.mp4`、`server.js` | 播放本地可跳转进度的演示视频 |
| 本地持久化 | `server.js` | 演示状态、请求校验、重置和静态资源服务 |

种子身份和厂家都是虚构的。种子店铺在主页标成示例。用户登记厂家时可填写一个 HTTPS 店铺链接。个人资料接受文字、简历或作品集链接以及 2 MB 内的 PDF。公开开关默认关闭，启用后在人才列表和地图显示名片及简历下载入口。

## 接口设计

写请求使用 `application/json`。参数校验失败返回 `400`，未知资源返回 `404`。错误体为 `{ "error": "提示信息" }`。

| 接口 | 请求要点 | 返回 |
| --- | --- | --- |
| `GET /api/bootstrap` | 无 | 厂家、项目、公开人才、行业、地理层级、成员点位、收藏、当前个人资料 |
| `GET /api/factories` | 可选 `q`、`category`、`industry`、`provinceId`、`cityId` | 匹配的厂家数组 |
| `POST /api/factories` | `name`、`category`、`product`、`summary`、`contact`，可带 `industry`、`cityId`、`district`、`address`、`lat` / `lon`、`shopName`、`shopUrl`、`custom`、`visits` | 新登记厂家 |
| `POST /api/opportunities` | `ownerType`、`type`、`title`、`overview`（或 `detail`）。厂家提供 `factoryId`，可填 `focus`（`upgrade` 或 `export`）和 `deliverable`，地点沿用厂家地址 | 新外包帖或采购需求 |
| `PUT /api/profile` | `name`、`cityId`、`district`、`role`、`bio`，可带 `address`、`lat` / `lon`、`portfolio`、`published`、`resume: {name, data}`（Base64） | 已保存的资料及简历元数据 |
| `GET /api/profile/resume` | 无 | 下载已公开的 PDF；未公开时返回 `404` |
| `POST /api/profile/verify` | `{ "country": "US" }` | 模拟认证状态和更新后的个人点位 |
| `PUT /api/favorites/:id` | 厂家 ID 与 `{ "saved": true }` 或 `false` | 收藏列表 |
| `GET /api/conversations/:id` | 厂家 ID 或带个人资料的机会 ID | 对话消息 |
| `POST /api/conversations/:id` | `text`，可选 `quoteId` 为 `product` 或 `summary` | 更新后的消息，引用由服务端解析 |
| `POST /api/chat/threads` | `factoryId`（可加 `planId` 开探访群）或 `personId` | `{ "threadId": "..." }`；同一对象复用同一条私聊 |
| `POST /api/media/preview` | `{ "factoryId": "zhiwu" }` | `{ "simulated": true, "url": "/images/promo.mp4" }` |
| `POST /api/reset` | `{ "confirm": true }` | 恢复初始演示数据 |

`Factory` 使用独立 ID。机会可以绑定厂家，也可以保存发布时的个人简介快照。聊天中的引用保存标题或简介，方便重放。

## 风险预案

| 情况 | 现场处理 |
| --- | --- |
| 在线街道底图加载失败 | 街区地图降级到本地地理轮廓并保留点位，也可切换离线地球。Google Maps 路线链接需要联网。 |
| 随意输入时翻译不符合预期 | 「填入示例问题」有可重复的双语输出。其他文本保留原文，规则客服给出示例答复。 |
| 展示机端口被占用 | 用 `PORT=4180 npm start` 改端口后打开打印出的本地地址。 |
| 上一轮留下测试内容 | 路演前点击「重置演示」并确认，再按 README 路径预演。 |
| 服务或浏览器临时故障 | 提前保留首页、厂家详情和引用消息的截图，路演前录制一条主流程作为备用。 |
| 需要多人真实使用 | 当前是单机模拟。对外部署前补账号、权限、数据来源校验、正式存储与服务密钥管理。 |
