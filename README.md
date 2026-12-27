# Time-lapse

## 中文

Time-lapse 为每个 Photoshop 画布单独保存延时记录。打开录制后，所有画布都会捕捉，直到关闭录制。关闭并重新打开 Photoshop 后，录制状态保持不变。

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

1. 打开文档，开启 **Time-lapse Recording**。之后切换到其他画布也会继续录制。
2. 编辑画布。时长按 25 fps 由当前画布的捕捉帧计算，大小为这些帧占用的磁盘空间。
3. 点击 **Export video**，选择 MP4 的保存位置。
4. 点击 **Delete record**，再点 **Confirm**，删除当前画布的记录。

录制只包含画布内容，并铺满视频。默认中等 JPEG 质量，长边最多 1280 像素。

## English

Time-lapse keeps a separate time-lapse for each Photoshop canvas. Turn recording on once, and every canvas keeps capturing until you turn recording off. The recording switch stays as you left it after you close and reopen Photoshop.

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

1. Open a document and turn on **Time-lapse Recording**. Switching to another canvas keeps recording.
2. Edit the canvas. Duration comes from the current canvas frames at 25 fps. Size is the disk space those frames use.
3. Click **Export video**, then choose where to save the MP4.
4. Click **Delete record**, then **Confirm**, to remove the current canvas record.

Capture records only the canvas and fills the video with it. The default is medium JPEG quality with a 1280 px long side.
