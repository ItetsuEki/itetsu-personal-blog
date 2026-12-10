# ITETSU'S SOFTWARE SHELF

Next.js App Router、React 和 TypeScript 负责公开页面与管理界面。独立的 Node.js HTTP 服务负责登录、内容和图片。Docker Compose 连接 PostgreSQL。直接在本机预览时使用 Node.js 22.13+ 内置的 SQLite。

## Windows 本地预览

第一次在项目根目录安装依赖。

```powershell
cd 'E:\AI项目\软件\博客网站\personal-blog'
npm.cmd run setup
```

之后在同一个 PowerShell 用一条命令启动前后端。输入至少 12 个字符的本地后台密码，保持窗口运行。按 Ctrl+C 停止两个进程。

```powershell
npm.cmd start
```

首页 http://127.0.0.1:3000/，后台 http://127.0.0.1:3000/admin。API 的独立健康检查地址是 http://127.0.0.1:8001/healthz。预览数据写到 `data/`。

## Docker Compose 和 PostgreSQL

需要在页脚显示 ICP 备案号时，在部署目录的 `.env` 中填写 `BLOG_ICP_FILING`，由 Web 容器在运行时读取。留空时页脚不显示备案号。修改配置后运行 `docker compose up -d --wait web` 应用。

在新版根目录复制 .env.example 为 .env，填写 BLOG_ADMIN_PASSWORD 和 POSTGRES_PASSWORD。首次部署到现有主机时，给 BLOG_WEB_PORT 选择空闲端口，先让旧博客继续服务。HTTPS 反向代理上线时设 BLOG_SECURE_COOKIE=1。本地 HTTP 预览使用默认值。

```powershell
docker compose up -d --build --wait
```

Compose 依次等待 PostgreSQL、Node.js API 和 Next.js 的健康检查。只有 Next.js 映射到宿主机回环地址。验收时用 `docker compose ps` 和 `curl -fsS http://127.0.0.1:3000/healthz`（端口按 BLOG_WEB_PORT 调整）。确认新版页面与旧数据均正常后，再将现有 Nginx 站点的 upstream 切到该端口，测试配置并重载 Nginx。旧容器和原数据目录可以保留用于回退。

PostgreSQL 用 Compose 命名卷持久化，图片在新版 data/images。要导入原稿，先把旧站数据副本放到新版 data/legacy，运行以下命令。导入命令在 API 容器内使用 PostgreSQL，和 Windows 上的 SQLite 预览数据各自独立。

```powershell
docker compose exec api node import.mjs /data/legacy
```

## 功能和数据

- 公开路由为 /、/works、/entry/<id>、/articles、/article/<id>。后台为 /admin、/admin/projects、/admin/articles。
- 保留日夜玻璃主题、首页精选、开场动画、标签筛选、项目外链及文章 Markdown。后台支持草稿、发布、撤回、删除确认、Markdown 预览、插图和图片宽度／对齐。
- 管理后台的「关于链接」支持上传首页「关于我」图片。图片保存在 `data/images/`，保存设置后会在公开首页显示。
- Node.js 后端使用参数化 SQL。每条创建、更新和删除独立写入，不再整体重写 JSON。当前包含首版建表，后续改变数据库结构时应添加独立版本迁移。
- 生产部署前应在目标环境验证 PostgreSQL 数据导入、反向代理 HTTPS、凭据和备份恢复，并保持现有服务器发布边界。
