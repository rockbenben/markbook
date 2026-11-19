import type { Lang } from "./index";

/**
 * 内置示例书。
 *
 * 既让用户「先看看」立刻体验阅读，本身又是一份简短使用说明（按 # 标题分章）。
 * 以纯内存内容载入、没有可写的文件句柄，所以示例只读：能读能搜，改不了也存不回
 * —— 它本来就没有对应的磁盘文件。
 * 不放进 UIStrings —— 那里只收界面固定文案，这是书稿内容。
 */
const zh = `# 欢迎使用 MarkBook
MarkBook 把一堆 .md / .txt 文本聚合成一本可连续阅读、可搜索、可编辑的「书」。全部在你的浏览器里完成,文件不会上传到任何服务器。当前打开的是只读示例;打开你自己的文件后即可编辑。

# 怎么打开你自己的书
点顶部的「打开书库」，然后选择文件夹或单个文件。文件夹中的每个 Markdown 或纯文本文件都是一章，大文件则按标题自动分章。手机上可以从「更多」打开书库。

# 阅读
用「目录」按标题找章节，或用「搜索全文」找正文中的词句。底栏可以翻章、查看进度、给当前章加书签。顶部的「书签」可以跳到收藏的章节。

# 编辑(需 Chrome / Edge)
打开可编辑的文件后，点底栏的编辑按钮修改当前章，按 Ctrl/Cmd+S 保存回原文件。目录里可以新建、重命名或删除章节，「更多」里可以查找替换。

# 个性化
打开「阅读设置」可调整字号、行距、字体、页宽与背景。在「更多」中可切换排版和原文，也可以进入沉浸阅读。
`;

const zhTW = `# 歡迎使用 MarkBook
MarkBook 把一堆 .md / .txt 文字檔聚合成一本可連續閱讀、可搜尋、可編輯的「書」。全部在你的瀏覽器裡完成，檔案不會上傳到任何伺服器。目前開啟的是唯讀範例；開啟你自己的檔案後即可編輯。

# 怎麼開啟你自己的書
點選頂部的「開啟書庫」，然後選擇資料夾或單一檔案。資料夾中的每個 Markdown 或純文字檔案都是一章，大檔案則會依標題自動分章。手機上可以從「更多」開啟書庫。

# 閱讀
用「目錄」依標題找章節，或用「搜尋全文」找內文中的詞句。底部工具列可以翻章、查看進度、為目前章節加入書籤。頂部的「書籤」可以跳到收藏的章節。

# 編輯（需 Chrome / Edge）
開啟可編輯的檔案後，點選底部工具列的編輯按鈕修改目前章節，按 Ctrl/Cmd+S 存回原檔案。目錄裡可以新增、重新命名或刪除章節，「更多」裡可以尋找取代。

# 個人化
開啟「閱讀設定」可調整字級、行距、字型、頁寬與背景。在「更多」中可切換排版和原文，也可以進入沉浸閱讀。
`;

const en = `# Welcome to MarkBook
MarkBook gathers a pile of .md / .txt files into one continuous, searchable, editable "book". Everything happens inside your browser — no file is ever uploaded to a server. This built-in sample is read-only; open your own files to edit them.

# Opening your own book
Choose Open library, then pick a folder or a single file. Each Markdown or plain text file in a folder becomes a chapter. A single large file is split by its headings. On a phone, Open library is in the More menu.

# Reading
Use the table of contents to find chapters by title or the search field to find words in the text. Use the bottom bar to move between chapters, check your progress, or save a bookmark. Open Bookmarks at the top to return to a saved chapter.

# Editing (needs Chrome / Edge)
After opening a writable file, choose Edit chapter in the bottom bar. Press Ctrl/Cmd+S to save to the original file. Use the table of contents to create, rename, or delete chapters, or open More to find and replace text across the book.

# Making it yours
Open Reading settings to adjust type size, line height, font, page width, and background. Use the More menu to switch between rendered and source text or enter immersive reading.
`;

export const SAMPLE_BOOK: Record<Lang, string> = { zh, "zh-TW": zhTW, en };
