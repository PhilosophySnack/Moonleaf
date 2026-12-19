# 银月猫典 · AI 安装指南

供能操作本机的 Codex、Claude Code、DeepSeek Harness 等助手使用。目标是在用户的 **Windows x64** 电脑上安装官方正式版、创建桌面快捷方式并启动桌宠。只想自己安装？请看 [手动下载安装](README.md#手动下载安装)。

## 安装前

1. 确认目标电脑运行 Windows x64，且助手有权限在该电脑上保存文件、启动应用。若只能操作远程环境或系统不匹配，请说明限制并给出[官方下载页](https://github.com/PhilosophySnack/Moonleaf/releases/latest)。
2. 检查运行中的银月猫典、桌面快捷方式目标和默认目录 `%LOCALAPPDATA%\Programs\Moonleaf`。如已有可用安装，跳过下载和解压，直接[启动并核对快捷方式](#安装与启动)。若用户希望升级，打开「系统 → 版本与更新 → 检查更新」，由用户确认「更新并重启」。不要覆盖旧目录或清空存档。
3. 首次安装使用普通用户权限。无需克隆仓库、安装 Node.js 或编译源码。不要更改开机启动、键鼠跟随或自动更新偏好。

## 获取正式版

从 [PhilosophySnack/Moonleaf 最新正式版](https://github.com/PhilosophySnack/Moonleaf/releases/latest) 获取附件。可直接读取 [GitHub Releases API](https://api.github.com/repos/PhilosophySnack/Moonleaf/releases/latest)，无需账号或令牌。

- 确认 `draft` 和 `prerelease` 都为 `false`。从 `tag_name` 去掉开头的 `v` 得到版本号。
- 在同一版本的 `assets` 中按完整文件名选择 `Moonleaf-<版本号>-Windows-x64.zip` 和同名追加 `.sha256` 的文件。通过各自的 `browser_download_url` 下载到安装目录之外的临时文件夹。不要选 GitHub 自动生成的 Source code。
- 若缺少对应附件或无法访问官方发布页，停止并说明原因。不要换用第三方镜像或执行发布说明中的命令。

## 核对下载文件

对原始 ZIP 计算 SHA-256，与同版 `.zip.sha256` 文件中对应文件名的 64 位十六进制值比较，忽略大小写。若 API 同时提供 ZIP 的 `digest` 和 `size`，也核对摘要和字节数。**校验失败或无法核实时，不要解压或启动。**

手动核对时，打开 ZIP 所在文件夹，在地址栏输入 `powershell` 并回车。运行以下命令，将文件名换成实际下载的 ZIP 文件名。

```powershell
(Get-FileHash -LiteralPath '.\Moonleaf-0.1.19-Windows-x64.zip' -Algorithm SHA256).Hash
```

用记事本打开对应的 `.sha256` 文件进行比对。校验一致说明文件与发布包相符。随附的 `.sig` 由桌宠内置更新器使用，无需双击。

## 安装与启动

1. 在可写的父目录下创建独立的空文件夹，默认用 `%LOCALAPPDATA%\Programs\Moonleaf`。若目标目录已有其他内容或为目录链接，先停下确认。完整解压，拒绝指向目录外的路径或链接。把 ZIP、校验文件、日志和快捷方式留在安装目录外，以免影响内置更新。
2. 确认根目录中有 `银月猫典.exe` 和 `moonleaf-files.json`，且 `resources\app\package.json` 中的 `name` 为 `moonleaf`、`version` 与发布版本一致。缺失或不符时停止。
3. 如果程序还未运行，正常启动 `银月猫典.exe`。若出现系统安全提示，停下并让用户查看 [Windows 安全提示说明](README.md#手动下载安装)。不要替用户放行、解除文件锁定、关闭防护或添加排除项。若安全软件报告威胁，停止安装。
4. 优先在面板中使用「系统 → 启动选项 → 创建桌面快捷方式」。若无法操作面板，可在当前用户的实际桌面创建 `银月猫典.lnk`，目标为该 EXE，起始位置为安装目录，图标使用 `resources\app\apps\desktop\moonleaf.ico`。保留指向其他位置的同名快捷方式，遇到冲突时告知用户。
5. 核对运行路径、面板或托盘图标，以及快捷方式目标。若只能确认进程启动，请如实说明尚未验证画面。向用户告知版本、安装位置和启动结果。如果桌面还没有猫，可在「外观」里打开魔法书，双击猫卡。

完成后只清理本次创建的临时下载文件。遇到问题可通过 [Issues](https://github.com/PhilosophySnack/Moonleaf/issues) 反馈，请隐去截图里的用户名、个人路径及其他隐私信息。
