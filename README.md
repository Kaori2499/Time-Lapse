# Time-lapse

## 中文

Time-lapse 为每个 Photoshop 画布单独录制延时。打开一次录制后，关闭并重新打开 Photoshop 仍会继续捕捉，直到关闭录制。

### 要求

- Windows
- Photoshop 24.2 或更高版本
- 已启用生成器（Generator）

### 安装

1. 下载并解压安装包。
2. 双击 `安装 Install.bat`。
3. 如果安装失败，右键该文件，选择以管理员身份运行。
4. 打开 Photoshop，进入 **编辑 → 首选项 → 增效工具**，勾选 **启用生成器**。
5. 重启 Photoshop，打开 **Plugin > Time-lapse**。

### 使用

1. 打开文档，开启 **Time-lapse Recording**。
2. 编辑画布。时长按 25 fps 由捕捉帧计算，大小为这些帧占用的磁盘空间。
3. 点击 **Export video**，选择 MP4 的保存位置。
4. 点击 **Delete record**，再点 **Confirm**，删除当前画布的录制。

录制只包含画布内容，并铺满视频。默认中等 JPEG 质量，长边最多 1280 像素。

## English

Time-lapse records each Photoshop canvas as its own time-lapse. Turn recording on once for a document. Capture continues after you close and reopen Photoshop, until you turn recording off.

### Requirements

- Windows
- Photoshop 24.2 or later
- Generator enabled in Photoshop

### Install

1. Download and extract the zip.
2. Double-click `安装 Install.bat`.
3. If install fails, right-click that file and choose **Run as administrator**.
4. In Photoshop, open **Edit → Preferences → Plugins** and check **Enable Generator**.
5. Restart Photoshop, then open **Plugin > Time-lapse**.

### Use

1. Open a document and turn on **Time-lapse Recording**.
2. Edit the canvas. Duration comes from the captured frames at 25 fps. Size is the disk space those frames use.
3. Click **Export video**, then choose where to save the MP4.
4. Click **Delete record**, then **Confirm**, to remove the current canvas recording.

Capture records only the canvas and fills the video with it. The default is medium JPEG quality with a 1280 px long side.
