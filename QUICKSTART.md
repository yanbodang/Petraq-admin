# 快速启动指南

把管理后台在本机跑起来的最短步骤。页面和功能说明见 [README.md](README.md) 和 [FEATURES.md](FEATURES.md)。

## 准备

- Node.js 18 或更高版本
- 一个可访问的 PetraQ Backend。后台不带模拟数据，没有后端就无法登录。本地启动后端的方法见 `petraq-backend/README.md`，它默认监听 4020 端口。
- 一个在 PetraQ App 注册过的账号

## 步骤

### 1. 安装依赖

```bash
npm install
```

### 2. 配置后端地址

在项目根目录新建 `.env.local`，写入后端地址：

```
VITE_PETRAQ_ADMIN_API_BASE_URL=http://localhost:4020
```

这个文件已被 `.gitignore` 忽略，不会被提交。修改后需要重启开发服务器才生效。

### 3. 启动开发服务器

```bash
npm run dev
```

浏览器会自动打开 `http://localhost:3000`。

### 4. 登录

在登录页任选一种方式：

- 用 PetraQ App 扫描页面上的二维码，并在 App 里确认
- 输入 App 账号的邮箱和密码

登录后进入系统概览。账号属于多个家庭时，可以在页面顶部切换家庭。

## 构建

```bash
npm run build
```

产物输出到 `dist` 目录。构建时同样需要 `VITE_PETRAQ_ADMIN_API_BASE_URL`，它会被写进产物里。

```bash
npm run preview
```

在本地预览构建结果。部署步骤见 [DEPLOY.md](DEPLOY.md)。

## 常见问题

### 页面提示"PetraQ Backend 尚未配置"

没有设置 `VITE_PETRAQ_ADMIN_API_BASE_URL`。按第 2 步创建 `.env.local`，然后重启 `npm run dev`。

### 登录或读取数据失败

- 确认后端已启动，并且 `.env.local` 里的地址和端口正确。
- 后端默认只允许来自 `http://localhost:3000` 的跨域请求。如果后台跑在别的地址或端口，需要把后端的 `CORS_ORIGIN` 环境变量改成对应的地址。

### 3000 端口被占用

修改 `vite.config.ts` 里的 `server.port`，并按上一条同步修改后端的 `CORS_ORIGIN`。

### 用着用着回到了登录页

会话已过期。重新登录后会回到刚才的页面。

### 看不到某位成员或某只宠物的健康数据

对方没有开启共享。成员的数据只有本人或开启共享后才可见，宠物的数据只有主人或共享给家庭后才可见。共享在 App 里设置，后台不能代为开启。
