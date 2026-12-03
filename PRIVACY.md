# 截页拾文 · FolioSnip 隐私说明

[English](#english) · 适用于桌面浏览器扩展 1.0

你从工具栏启动扩展时，它会按你的选择截取当前标签页的可见画面、滚动页面或读取网页正文、选区、标题及网址。生成的 Markdown 包含来源网址。截图、文字、标注和错误提示只存在本次操作的内存中；刷新或关闭预览后，扩展没有可恢复的历史记录。

- **本地处理。** 扩展不向开发者上传页面内容，不使用账号、遥测、广告或云端同步。它使用 `activeTab` 和 `scripting` 处理你主动选择的页面，没有申请对所有网站的常驻访问权限。
- **图片请求。** 打开原网页或滚动截图时，网页本身可能加载资源。选择「下载离线包 ZIP」时，扩展会从文档中的图片地址取图；图片服务器会收到请求（包括请求的网址和网络连接的 IP 地址）。扩展不随请求发送登录 Cookie，并要求不使用 HTTP 缓存。无法打包的图片会保留原链接，之后在其他软件中打开文档时，仍可能请求原地址。
- **由你保留的副本。** 只有在你点击复制或下载时，扩展才把结果写入系统剪贴板或保存为文件。关闭预览不会清除这些副本；请通过系统剪贴板或文件管理器处理它们。分享 Markdown 前请检查原文链接里是否含有私人参数。

如需询问数据处理方式，请使用项目仓库的 Issues；公开反馈无需附上私密页面、截图或完整浏览记录。

## English

Applies to the FolioSnip desktop extension, version 1.0.

When you invoke the extension, it captures the current tab, scrolls it, or reads its article, selection, title and URL, depending on the action you choose. Exported Markdown includes a source URL. Captures, text, annotations and error messages are held in memory for the current operation. Refreshing or closing the preview leaves no recoverable history in the extension.

- **Local processing.** The extension does not upload page content to the developer or use accounts, telemetry, ads or cloud sync. It uses `activeTab` and `scripting` on the tab you invoke it on, without permanent access to all websites.
- **Image requests.** The page itself may load resources when you open or scroll it. Offline ZIP export requests images from their source URLs. Image hosts receive the requested URL and the connecting IP address. These requests omit login cookies and bypass the HTTP cache. Unavailable images retain their original links, which another viewer may request when you open the document.
- **Copies you keep.** Copy and download actions write the result to your system clipboard or a file. Closing the preview does not erase these copies; manage them with your system clipboard or file manager. Before sharing Markdown, check the source URL for private parameters.

Use the repository’s Issues for questions about data handling. Do not attach private pages, screenshots or browsing history to a public report.
