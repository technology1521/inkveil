# Inkveil

[**在线试用**](https://technology1521.github.io/inkveil/#zh) · [下载单文件离线版](https://github.com/technology1521/inkveil/releases/latest/download/inkveil.html) · [源码 ZIP](https://github.com/technology1521/inkveil/archive/refs/heads/main.zip) · [English](README.md) · [MIT 许可](LICENSE)

给 Issue 配一张清楚的截图。用纯色矩形遮住账号信息，用箭头指出报错位置，再给复现步骤编号。分享前，Inkveil 会重新打开导出的 PNG，逐像素核对遮挡范围。

[![Inkveil 示例中的两个黑色矩形遮住邮箱和预览地址，编号和箭头标出重新运行按钮及报错位置。](docs/preview-zh.png)](https://technology1521.github.io/inkveil/#zh)

**试试示例**

1. 打开示例，查看虚构的 Harbor 构建面板截图。编号 1 指向 **Run again**，编号 2 标出 **413 Content Too Large**。上传失败是因为 29.8 MB 的压缩包超过了 25 MB 限制。
2. 拖开第一个黑色矩形，查看下方的虚构邮箱，再点击撤销。编辑期间仍可调整遮挡。
3. 点击「检查 PNG」。这份 1,440 × 912 的导出图里，共有 24,938 个遮挡像素通过核验。切换到 100% 查看边缘，再下载或复制 PNG。

| [虚构原图](examples/harbor.png) | [用于 Issue 的配图](examples/issue.png) |
| --- | --- |
| ![未标注的预览构建失败页面](examples/harbor.png) | ![遮住账号和地址，添加两个步骤和箭头后的图片](examples/issue.png) |

**标注自己的截图**

打开离线 HTML 或解压源码后双击 `index.html`。无需账户、服务器或运行时依赖。打开、拖入或粘贴一张静态 PNG、JPEG 或 WebP。载入新图或切回示例会替换当前编辑，磁盘上的原文件保持不变。

| 工具 | 快捷键 | 用法 |
| --- | --- | --- |
| 移动 | V | 拖动标注调整位置。拖动矩形角点、箭头端点或圆形控制点调整大小。被其他标注盖住时，可从列表选中。 |
| 遮挡 | M | 拖动绘制不透明的纯色矩形。敏感文字周围多留一些余量。 |
| 编号 | S | 点按添加下一个编号。删除后，后面的步骤会重新编号。 |
| 箭头 | A | 从箭尾拖到目标位置。 |
| 平移 | H | 放大后拖动查看细节。点击百分比回到原始尺寸，点击「适应」查看全图。 |

选中标注后可直接输入像素坐标。方向键微调 1 像素，按住 Shift 微调 10 像素。Delete 删除，Ctrl 或 ⌘ Z 撤销，加 Shift 重做。Esc 取消拖动。

**核验能确认什么**

- 编辑器在内存里保留原图和撤销记录。录制编辑过程可能暴露被遮住的内容。提交 Issue 时请附上检查过的 PNG。
- 按方向校正后的原始像素尺寸导出，缩放比例不影响成图。透明区域合成到白底，接着绘制箭头、编号，最后覆盖纯色矩形。遮挡边界向外取整到完整像素。
- 新 PNG 仅保留 `IHDR`、`IDAT`、`IEND` 数据块，不夹带源文件、EXIF、内嵌缩略图或可编辑图层。下载文件统一命名为 `inkveil.png`。浏览器支持写入图片时，也可复制同一份 PNG。
- 工具把导出文件重新解码到独立预览中。每个遮挡像素都必须是完全不透明的 `#14151b`，重叠部分只统计一次。若有不符，导出会停止。**工具无法识别遗漏的敏感信息。** 请检查账号、标签页、地址、头像和遮挡边缘。

图片最大 32 MiB，每边最多 8,192 像素，总计不超过 16,777,216 像素。支持 100 个标注和最近 100 步撤销。设备可用内存也会限制大图处理。图片仅在本机处理，应用不会上传图片或跨会话保存编辑记录。

**本地验证**

使用 Node.js 22 或以上版本执行几何、历史记录和像素核验测试。

```sh
node --test tests/ink.test.cjs tests/pixels.test.cjs
```

可选的离线浏览器测试使用 Playwright、Chromium 和 Sharp。要使用本机 Chrome，请设置环境变量 `INKVEIL_BROWSER=chrome`。运行 `node tests/browser.cjs`，也可在末尾传入单文件 HTML 路径。测试会模拟剪贴板、独立解码实际下载的 PNG、核对遮挡边缘并模拟触控操作。
