# PetraQ 家庭管理后台

PetraQ 的网页管理后台。家庭成员用它查看家里每个人和每只宠物的健康状况、设备状态、医疗档案和家庭邀请。

后台本身不保存数据，所有内容都从 PetraQ Backend（`petraq-backend`）读取，只显示已明确授权共享的健康数据。

功能的完整清单见 [FEATURES.md](FEATURES.md)。

## 页面

| 菜单 | 路径 | 内容 |
| --- | --- | --- |
| 系统概览 | `/dashboard` | 成员数、宠物数、需要留意的人数、在线设备数，全家健康一览和当前告警 |
| 我的家庭 | `/families` | 每位成员的卡片、名下宠物、共享状态，移除成员 |
| 家庭成员 | `/users` | 成员列表：角色、共享状态、健康评分、最近更新 |
| 宠物与设备 | `/pets-devices` | 宠物的评分和最新指标；设备的在线状态、电量、固件 |
| 健康数据 | `/health` | 每人摘要卡片、可筛选的趋势图、明细表 |
| 健康详情 | `/subjects/:type/:id` | 单个成员或宠物的评分、指标、告警、趋势、设备、医疗档案 |
| 家庭邀请 | `/invitations` | 创建邀请二维码、复制链接、撤销 |
| 宠物医疗 | `/medical` | 宠物医疗档案，到期和逾期统计 |
| 授权与隐私 | `/consent` | 每位成员对人和宠物健康数据的授权记录 |
| 操作记录 | `/operations` | 后端执行过的数据同步记录 |
| 系统设置 | `/settings` | 当前角色、数据边界和数据处理说明（只读） |
| 设备数据与诊断 | `/device-data` | 指标趋势、诊断记录、设备原始数据包 |

健康详情页没有菜单项，从概览、成员、宠物、健康数据等页面点姓名或卡片进入。`:type` 是 `member` 或 `pet`。

## 登录

登录页（`/login`）有两种方式：

- **App 扫码**：在 PetraQ App 的设置里扫描页面上的二维码，确认后页面自动登录。二维码两分钟内有效。
- **邮箱和密码**：使用在 PetraQ App 注册的账号。

另外，App 里的一键登录链接会打开 `/sso`，用一次性授权码换取会话。

会话保存在浏览器本地。后端返回 401（会话过期或失效）时，后台会自动退出并回到登录页，重新登录后回到原来的页面。

## 本地运行

需要 Node.js 18 或更高版本，以及一个可访问的 PetraQ Backend。

```bash
npm install
```

在项目根目录新建 `.env.local`（已被 `.gitignore` 忽略），写入后端地址。后端本地默认监听 4020 端口：

```
VITE_PETRAQ_ADMIN_API_BASE_URL=http://localhost:4020
```

```bash
npm run dev
```

开发服务器在 `http://localhost:3000` 启动。没有配置后端地址时，登录和所有数据请求都会报"PetraQ Backend 尚未配置"。

### 环境变量

| 变量 | 作用 |
| --- | --- |
| `VITE_PETRAQ_ADMIN_API_BASE_URL` | 后端地址，必填 |
| `VITE_BASE_PATH` | 生产构建的部署子路径，默认 `/Petraq-admin/`；开发模式固定为 `/` |
| `VITE_ENABLE_QA_TEST_SYNC` | 设为 `true` 时在生产构建里也显示"同步测试数据"按钮；开发模式下始终显示 |

### 脚本

| 命令 | 作用 |
| --- | --- |
| `npm run dev` | 启动开发服务器 |
| `npm run build` | 类型检查并构建到 `dist`，同时复制一份 `404.html` 供 GitHub Pages 的前端路由使用 |
| `npm run build:aliyun` | 用 `.env.aliyun` 的配置构建 |
| `npm run preview` | 本地预览构建产物 |
| `npm run lint` | ESLint 检查 |

## 技术栈

- React 18、TypeScript、Vite 5
- Ant Design 5
- React Router 6
- Recharts（图表）
- Day.js（日期）
- qrcode.react（登录和邀请二维码）

## 项目结构

```
petraq-admin/
├── src/
│   ├── App.tsx                    # 路由
│   ├── main.tsx                   # 入口
│   ├── i18n.tsx                   # 中英文切换
│   ├── index.css                  # 全局样式
│   ├── auth/
│   │   └── AuthContext.tsx        # 登录会话，会话过期时退出
│   ├── components/
│   │   ├── Layout/MainLayout.tsx  # 侧边菜单、顶部家庭切换和语言切换
│   │   ├── MetricChart.tsx        # 单个指标的趋势图
│   │   ├── FamilyDeviceTrends.tsx # 成员设备的原始读数趋势
│   │   └── DeviceStatusTag.tsx    # 设备在线/离线标签
│   ├── hooks/
│   │   ├── useActiveGroup.tsx     # 当前选中的家庭
│   │   ├── useRemoteGroupData.ts  # 当前家庭的快照和健康记录
│   │   └── useRead.ts             # 通用的异步读取
│   ├── pages/                     # 每个页面一个文件，见上表
│   ├── services/
│   │   ├── adminAuth.ts           # 登录、扫码登录、一键登录
│   │   ├── groupSyncService.ts    # 后端接口和数据类型
│   │   └── petraqAdminData.ts     # 页面共用的类型和小工具
│   └── utils/
│       ├── timeAxis.ts            # 时间轴刻度
│       ├── labels.ts              # 指标、角色、状态等的显示名称和数值格式
│       └── devices.ts             # 设备在线判断
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 数据与权限

- 顶部可以切换家庭（账号属于多个家庭时出现），所有页面跟随切换，选择会被记住。
- 成员的健康数据只有本人或已开启共享时才可见；宠物的健康数据只有主人或已共享给家庭时才可见。未共享的成员和宠物仍会出现在列表里，但不显示数据。
- 未共享的医疗档案只有记录人自己能看到。
- 设备在最近五分钟内上报过即视为在线；指标超过 24 小时没有更新会标记为"数据较旧"。

## 部署

- **GitHub Pages**：`.github/workflows/deploy.yml` 在推送到 `main` 或 `master` 时构建并发布。该工作流的构建步骤没有设置 `VITE_PETRAQ_ADMIN_API_BASE_URL`，需要另行提供后端地址。
- **阿里云**：`npm run build:aliyun`。

步骤和检查项见 [DEPLOY.md](DEPLOY.md) 和 [DEPLOY_CHECKLIST.md](DEPLOY_CHECKLIST.md)。

## 已知限制

- 后端登录目前只返回家庭管理员角色，代码里平台级（超级管理员）的视图实际不会出现。
- 系统设置页只显示信息，不能修改设置。
- 后端没有通用的操作审计，操作记录页只有数据同步记录。
- 没有数据导出功能。

## 许可证

Copyright © 2025 PetraQ. All rights reserved.
