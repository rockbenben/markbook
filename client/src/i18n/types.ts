/**
 * 界面文案表的类型定义。
 *
 * 只放**界面固定文案**，不放你的书稿内容。
 * 加一种语言 = 新建一份实现了 UIStrings 的文件，再到 index.ts 的 Lang / TABLES 里登记 ——
 * TypeScript 会替你检查三张表有没有漏译。新增键要三语同时补；占位符写成 `{name}`，
 * 同一键在三张表里的占位符名称必须一致（tests/client/i18nLang.test.ts 会查）。
 */
export interface UIStrings {
  /* 品牌 */
  appName: string;

  /* 顶栏 · 导航（翻章按钮在底栏） */
  toc: string;
  showToc: string;
  hideToc: string;
  prevChapter: string;
  nextChapter: string;
  search: string;
  /* 无障碍:跳过页头的重复导航,直接进入正文 */
  skipToContent: string;

  /* 顶栏 · 显示 */
  viewRender: string;
  viewSource: string;
  immersive: string;
  exitImmersive: string;
  toggleTheme: string;
  toDark: string;
  toLight: string;
  themeLockedHint: string;

  /* 顶栏 · 书库 */
  bookmarks: string;
  noBookmarks: string;
  removeBookmark: string;
  recentSources: string;
  refresh: string;
  more: string;
  settings: string;
  repo: string;

  /* 通用动作 */
  ok: string;
  cancel: string;
  close: string;
  save: string;
  saving: string;
  saved: string;
  delete: string;
  rename: string;
  create: string;
  preview: string;
  loading: string;
  localSourceHint: string;
  folderPreferences: string;
  folderPreferencesHint: string;
  localSelecting: string;
  localAuthorizing: string;
  localReading: string;
  localOpened: string;
  localOpenedReadOnly: string;
  localCancelled: string;
  localPermissionDenied: string;
  noTextFiles: string;
  unsupportedTextFile: string;
  settingsLoadFailed: string;
  settingsSaved: string;
  loadChapterFailed: string;
  retry: string;
  prevPage: string;
  nextPage: string;

  /* 来源选择 */
  openSource: string;
  chapterCount: string;
  openFolder: string;

  /* 章节 */
  chapter: string;
  chapters: string;
  volume: string;
  newChapter: string;
  renameChapter: string;
  chapterOutline: string;

  /* 编辑器 */
  unsavedChanges: string;
  saveConflict: string;
  saveFailed: string;
  discardTitle: string;
  discardBody: string;
  discardAndLoad: string;
  overwriteTitle: string;
  overwriteBody: string;
  forceOverwrite: string;
  autoSaving: string;
  unsaved: string;
  twoPane: string;
  onePane: string;
  autoSave: string;
  externallyModified: string;
  closeDiscarding: string;
  keepEditing: string;
  discardAndReload: string;

  /* 整理（TidyModal 的规则项） */
  tidyTooltip: string;
  tidyGarbled: string;
  tidyWatermark: string;
  tidyDupLines: string;
  tidyRules: string;
  tidyBlankLines: string;
  tidyFullWidth: string;
  tidyPageNumbers: string;
  tidyDoneChapter: string;
  tidyFailed: string;
  tidyWholeConfirmTitle: string;
  tidyWholeConfirmBody: string;
  tidyWholeBook: string;
  tidyWholeBookEllipsis: string;
  tidyDoneFiles: string;
  tidyApplyChapter: string;
  tidyPreviewTitle: string;
  tidyPreviewEmpty: string;
  tidyNothingInChapter: string;
  tidyEffectLines: string;
  tidyPreviewTruncated: string;

  /* 查找替换 */
  findReplace: string;
  findLabel: string;
  replaceLabel: string;
  useRegex: string;
  replaceAll: string;
  noMatches: string;

  /* 整理 */
  tidy: string;
  tidyNoChange: string;

  /* 导出 */
  export: string;
  exportFormat: string;
  exportScope: string;

  /* 设置 */
  reading: string;
  fontSize: string;
  lineHeight: string;
  fontFamily: string;
  fontSystem: string;
  fontSerif: string;
  fontMono: string;
  pageWidth: string;
  pageWidthFull: string;
  paper: string;
  paperDefault: string;
  paperSepia: string;
  paperPaper: string;
  paperNight: string;
  indent: string;
  language: string;

  /* 设置弹窗 */
  interfaceSection: string;
  librarySection: string;
  appliesImmediately: string;
  appliesOnApply: string;
  apply: string;
  applyFailed: string;
  librarySource: string;
  rootDir: string;
  rootDirRequired: string;
  rootDirPlaceholder: string;
  browseDirs: string;
  collapse: string;
  parentDir: string;
  browseFailed: string;
  cannotBrowseHere: string;
  chapterOrder: string;
  chapterOrderHint: string;
  orderByFilename: string;
  orderByTitle: string;
  orderByVolume: string;
  orderManual: string;
  titleSource: string;
  titleSourceHint: string;
  titleFromHeading: string;
  titleFromFilename: string;

  /* 状态栏 */
  wordCount: string;

  /* 错误 / 空态 */
  empty: string;

  /* 查找替换（补充） */
  findEmpty: string;
  previewFailed: string;
  replaceConfirmTitle: string;
  replaceConfirmBody: string;
  replaceFailed: string;
  findReplaceTitle: string;
  regexShort: string;
  replacedSummary: string;
  matchSummary: string;

  /* 目录面板 */
  actionFailed: string;
  filterChapters: string;
  noFilteredChapters: string;
  chapterTitle: string;
  newTitle: string;
  deleteChapter: string;

  /* 阅读设置 */
  readingSettings: string;
  widthNarrow: string;
  widthMedium: string;
  widthWide: string;
  fontSizeLabel: string;
  lineHeightLabel: string;

  /* 来源选择（补充） */
  readFolderFailed: string;
  readFileFailed: string;
  cannotOpenReauth: string;
  openFailed: string;
  loadSampleFailed: string;
  sourceIntro: string;
  readOnlyHint: string;
  localOnlyBadge: string;
  openSingleFile: string;

  /* 导出 / 状态栏 / App 补充 */
  exportBook: string;
  noChaptersToExport: string;
  volumeLabel: string;
  volumeScope: string;
  volumePos: string;
  currentChapter: string;
  progressPercent: string;
  readingProgress: string;
  wsDisconnected: string;
  editChapter: string;
  editChapterNamed: string;
  loadingEditor: string;
  unbookmark: string;
  bookmarkCurrent: string;
  editCurrentChapter: string;

  /* 最后一批 */
  noRecent: string;
  remove: string;
  current: string;
  noSearchResults: string;
  searchFailed: string;
  searchFullText: string;
  aggregateTagline: string;
  aggregateIntro: string;
  chapterActions: string;
  tokenPrompt: string;
  diskChangedRejected: string;
  noFolderChosen: string;
  readOnlyMode: string;
  sameVolumeOnly: string;
  titleRequired: string;
  textLabel: string;
  uploadedSuffix: string;
  sampleFileName: string;
  sampleTitle: string;
  readTimeMin: string;
  readTimeHour: string;
  readTimeHourMin: string;
  occurrenceCount: string;

  /* 早前遗留在组件里的硬编码文案 */
  bookSummary: string;
  pagePos: string;
  lineLabel: string;
  outline: string;
  closeLoseChanges: string;
  deleteChapterBody: string;
  pdfHint: string;
  trustNote: string;
  trySample: string;
  emptyServerHint: string;
  openSettings: string;
  regexInvalid: string;
  browseUnavailable: string;
}
