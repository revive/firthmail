# FirthMail

Rust + Tauri 2 + React 19 写的桌面邮件客户端：**启动快、键盘优先、只做邮件**。

## 特点

- **多账户 / 统一收件箱**：IMAP + SMTP（含 Hotmail、Outlook 的 OAuth），也能把本机 EML 导入成一个账户；
  两个以上账户时顶部多一个「所有收件箱」。
- **三栏宽度可拖**：文件夹树、邮件列表、阅读区之间各有一条拖动把手，宽度记在本机，下次打开还在。
- **列表只放必要信息**：发件人、标题、时间，一行一封；未读蓝点、已回复紫箭头、附件、标签色块都收在这一行里。
  列表虚拟滚动，三万封和三百封一样顺。
- **就地回复**：回复 / 全部回复 / 转发直接盖在阅读区上，列表不动；改动 3 秒后自动存成草稿，
  发送时这份草稿原地变成已发送邮件。
- **正文安全渲染**：邮件 HTML 放在 Shadow DOM 里，样式和脚本出不来；正文里的链接一律交给系统浏览器，
  纯文本邮件里的网址自动变成可点链接。
- **标签**：预置「重要 / 紧急 / 待办」，也可以自己建（30 色调色板）。阅读区「标签」按钮、列表右键都能打；
  列表上方点标签只看带它的邮件；「管理标签」可以改名、换色、删除。
- **地址**：邮件头里的地址可点（直接写新邮件）、可一键复制、可加入地址簿；写信时按名字或地址自动补全。
- **键盘优先**：`Delete` 删除、`↑↓ / Home / End` 移动、`Ctrl+Q / Ctrl+U` 已读未读、
  `Ctrl+R / Ctrl+Shift+R / Ctrl+F` 回复 / 全部回复 / 转发。
- **3 秒自动已读**：在阅读区停留满 3 秒才标已读，快速翻过去的不算。
- **数据在本机**：SQLite 存邮件与全文索引，原始邮件按哈希分桶存放，密码进 Windows 凭据管理器。
- **导入 Outlook 数据文件**：内置 `ost2eml`，`.ost` / `.pst` 转成 EML 后按 Message-ID 去重导入。

不做日历、日程、待办清单——只有邮件。

## 下载

[Releases](https://github.com/revive/firthmail/releases) 里有现成的包：

| 平台 | 产物 |
| --- | --- |
| Windows x64 | `FirthMail_<版本>_x64-setup.exe`、`FirthMail_<版本>_windows-x64_portable.zip` |
| Debian 13 amd64 | `FirthMail_<版本>_amd64_debian13.deb`、`FirthMail_<版本>_linux-x86_64_portable.tar.gz` |

Windows 免安装版解压即可运行；Linux 的 deb 依赖 `libwebkit2gtk-4.1-0`、`libgtk-3-0t64`（trixie 的包名）。

## 构建

需要 Rust 工具链、Node 20+、pnpm，以及 Tauri 的平台依赖（Windows 装 WebView2 与 MSVC 工具链）。

```
cd apps/desktop
pnpm install
pnpm tauri dev                    # 开发（热更新）
pnpm tauri build --bundles nsis   # 安装包 → target/release/bundle/
```

测试：

```
cd apps/desktop && pnpm test      # 前端规则（node --test）
cargo test -p firthmail-desktop   # 引擎桥接
```

### Hotmail / Outlook 账户

微软关掉了这类邮箱的密码登录，必须走 OAuth。到 <https://portal.azure.com> 注册一个应用（免费）：
账户类型选「任何组织目录中的账户和个人 Microsoft 账户」，重定向 URI 选「公共客户端/本机」填
`http://localhost`，「身份验证」里允许公共客户端流，再添加 **Office 365 Exchange Online** 的
委托权限 `IMAP.AccessAsUser.All`、`SMTP.Send`。

把「应用程序(客户端) ID」填进应用设置即可；想让它对使用者透明，构建时编进去：

```
FIRTHMAIL_MS_CLIENT_ID=<GUID> pnpm tauri build --bundles nsis
```

## 发布

打一个 tag 并发布 Release（形如 `v0.2.0`），`.github/workflows/release.yml` 会自动在 Windows 和
Debian 13 上编译，把四个产物传回这个 Release。版本号取自 tag，会写进 `tauri.conf.json` 和
`package.json`，不用手工改。

## 许可证

**AGPL-3.0-only**，全文见 [LICENSE](LICENSE)。邮件引擎在 `vendor/flectar-mail`，同为 AGPL-3.0-only；
`vendor/` 各组件的来源与许可证见 [THIRD_PARTY.md](THIRD_PARTY.md)。
