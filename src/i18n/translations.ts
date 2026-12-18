import { ActionType, FileCategory, Language } from '../types/organizer';

export const UI_COPY: Record<
  Language,
  {
    brand: string;
    nav: {
      scan: string;
      categories: string;
      duplicates: string;
      quality: string;
      compress: string;
      lock: string;
      queue: string;
      desktop: string;
    };
    controls: {
      language: string;
      darkMode: string;
      lightMode: string;
      dryRunLabel: string;
      dryRunOn: string;
      dryRunOff: string;
      startScan: string;
      pauseScan: string;
      resumeScan: string;
      cancelScan: string;
      pickLocalFolder: string;
      resetWorkspace: string;
      buildActionPlan: string;
      approveSelected: string;
      approveAll: string;
      rejectSelected: string;
      uncheckAll: string;
      executeApproved: string;
      simulateDryRun: string;
      downloadDesktopZip: string;
      runUnitTests: string;
    };
    scan: {
      title: string;
      subtitle: string;
      drivesHeader: string;
      exclusionsHeader: string;
      addExclusionPlaceholder: string;
      addButton: string;
      destinationHeader: string;
      destinationRootLabel: string;
      structureLabel: string;
      structureCategory: string;
      structureCategoryExt: string;
      structureCategoryDate: string;
      keepRuleLabel: string;
      preferredPathLabel: string;
      progressScanned: string;
      progressSkipped: string;
      progressElapsed: string;
      progressEta: string;
      progressCurrent: string;
      localFolderHint: string;
    };
    categories: {
      title: string;
      subtitle: string;
      searchPlaceholder: string;
      all: string;
      colName: string;
      colCategory: string;
      colSize: string;
      colSourcePath: string;
      colTargetPreview: string;
    };
    duplicates: {
      title: string;
      subtitle: string;
      stage1: string;
      stage2: string;
      groupsFound: string;
      reclaimableSpace: string;
      keepRuleSelector: string;
      masterCopy: string;
      duplicateCandidate: string;
      makeMaster: string;
      noDuplicates: string;
    };
    quality: {
      title: string;
      subtitle: string;
      minWidth: string;
      minHeight: string;
      minSharpness: string;
      minSizeKb: string;
      reanalyze: string;
      flaggedCount: string;
      passedCount: string;
      sharpnessScore: string;
      dimensions: string;
      fileSize: string;
      aspectRatio: string;
      sideBySideTitle: string;
      flaggedPreview: string;
      referencePreview: string;
      verdictFlagged: string;
      verdictHealthy: string;
      selectPrompt: string;
    };
    queue: {
      title: string;
      subtitle: string;
      zeroUnapprovedBanner: string;
      deletionTargetLabel: string;
      recycleBinDefault: string;
      permanentDelete: string;
      permanentWarning: string;
      colApprove: string;
      colAction: string;
      colSource: string;
      colTarget: string;
      colSize: string;
      colReason: string;
      modalTitle: string;
      modalDryRunNote: string;
      modalLiveNote: string;
      modalConfirmBtn: string;
      modalCancelBtn: string;
      logTitle: string;
      undoBtn: string;
      rolledBackLabel: string;
      emptyQueue: string;
      emptyLogs: string;
    };
    desktop: {
      title: string;
      subtitle: string;
      stackTitle: string;
      setupTitle: string;
      testsTitle: string;
      codeBrowserTitle: string;
      copyFile: string;
      copied: string;
    };
    categoryNames: Record<FileCategory, string>;
    actionNames: Record<ActionType, string>;
    keepRules: {
      oldest: string;
      newest: string;
      preferred_path: string;
      shortest_path: string;
    };
  }
> = {
  en: {
    brand: 'Masar',
    nav: {
      scan: 'Phone Scan',
      categories: 'Media',
      duplicates: 'Duplicates & Similar',
      quality: 'Quality Sorter',
      compress: 'Video Compressor',
      lock: 'PIN Lock & Vault',
      queue: 'Trash Queue',
      desktop: 'Android APK',
    },
    controls: {
      language: 'العربية',
      darkMode: 'Dark Mode',
      lightMode: 'Light Mode',
      dryRunLabel: 'Safe Simulation',
      dryRunOn: 'Background Ready',
      dryRunOff: 'Live Execution',
      startScan: 'Scan Phone Media',
      pauseScan: 'Pause',
      resumeScan: 'Resume',
      cancelScan: 'Cancel',
      pickLocalFolder: 'Pick Phone Folder',
      resetWorkspace: 'Reset Sample Media',
      buildActionPlan: 'Build Plan',
      approveSelected: 'Approve Selected',
      approveAll: 'Approve All',
      rejectSelected: 'Reject Selected',
      uncheckAll: 'Clear',
      executeApproved: 'Move to .MasarTrash',
      simulateDryRun: 'Simulate',
      downloadDesktopZip: 'Download Android APK Project (.zip)',
      runUnitTests: 'Run Verification Tests',
    },
    scan: {
      title: 'Phone Storage Discovery',
      subtitle: 'Select phone folders, protect system paths, and scan photos and videos.',
      drivesHeader: 'Phone Folders',
      exclusionsHeader: 'Protected Exclusions',
      addExclusionPlaceholder: 'Exclude folder (e.g. WhatsApp/Backups)',
      addButton: 'Add',
      destinationHeader: 'Organization Settings',
      destinationRootLabel: 'Output Folder Path',
      structureLabel: 'Folder Structure',
      structureCategory: 'Output / Category',
      structureCategoryExt: 'Output / Category / Extension',
      structureCategoryDate: 'Output / Category / YYYY-MM',
      keepRuleLabel: 'Default Keep Rule',
      preferredPathLabel: 'Preferred Path Prefix',
      progressScanned: 'Files Scanned',
      progressSkipped: 'Excluded',
      progressElapsed: 'Elapsed',
      progressEta: 'Remaining',
      progressCurrent: 'Current File',
      localFolderHint: 'Pick a real folder from your phone or browser to inspect duplicates and quality.',
    },
    categories: {
      title: 'Phone Media Breakdown',
      subtitle: 'Automatic grouping by media type.',
      searchPlaceholder: 'Search filename or path...',
      all: 'All',
      colName: 'File Name',
      colCategory: 'Type',
      colSize: 'Size',
      colSourcePath: 'Phone Path',
      colTargetPreview: 'Target Path',
    },
    duplicates: {
      title: 'Duplicate & Similar Media',
      subtitle: 'Finds exact duplicates (SHA-256) and visually/name-similar photos and videos with thumbnails.',
      stage1: 'Stage 1 · Exact Byte Size Match',
      stage2: 'Stage 2 · SHA-256 + Similarity Verification',
      groupsFound: 'Groups Found',
      reclaimableSpace: 'Reclaimable Space',
      keepRuleSelector: 'Keep Rule',
      masterCopy: 'Keep (Original)',
      duplicateCandidate: 'Duplicate / Similar',
      makeMaster: 'Keep This Copy',
      noDuplicates: 'No duplicate or similar files found.',
    },
    quality: {
      title: 'Low-Quality & Blurry Image Inspector',
      subtitle: 'Analyzes pixel-level Laplacian variance, resolution bounds, and tiny compressed thumbnails.',
      minWidth: 'Min Width (px)',
      minHeight: 'Min Height (px)',
      minSharpness: 'Min Sharpness (Laplacian)',
      minSizeKb: 'Min File Size (KB)',
      reanalyze: 'Recalculate Quality',
      flaggedCount: 'Flagged Images',
      passedCount: 'Healthy Images',
      sharpnessScore: 'Laplacian Score',
      dimensions: 'Dimensions',
      fileSize: 'File Size',
      aspectRatio: 'Aspect Ratio',
      sideBySideTitle: 'Side-by-Side Visual Inspector',
      flaggedPreview: 'Selected Image Under Review',
      referencePreview: 'Sharp Reference Comparison',
      verdictFlagged: 'Flagged Low-Quality',
      verdictHealthy: 'Sharp & High-Res',
      selectPrompt: 'Select any image row to inspect sharpness and dimensions.',
    },
    queue: {
      title: 'Trash & Undo Log',
      subtitle: 'Move unwanted files safely to .MasarTrash.',
      zeroUnapprovedBanner: 'Safe Mode Active',
      deletionTargetLabel: 'Trash Target',
      recycleBinDefault: '.MasarTrash (Phone Safe Trash)',
      permanentDelete: 'Permanent Delete',
      permanentWarning: 'Permanent delete bypasses .MasarTrash.',
      colApprove: 'Select',
      colAction: 'Action',
      colSource: 'Source Path',
      colTarget: 'Target',
      colSize: 'Size',
      colReason: 'Reason',
      modalTitle: 'Confirm Action',
      modalDryRunNote: 'Simulation mode enabled.',
      modalLiveNote: 'Selected files will be moved.',
      modalConfirmBtn: 'Confirm',
      modalCancelBtn: 'Cancel',
      logTitle: 'Operation Log',
      undoBtn: 'Undo',
      rolledBackLabel: 'Restored',
      emptyQueue: 'No pending items.',
      emptyLogs: 'No operations logged yet.',
    },
    desktop: {
      title: 'Android Phone App (APK)',
      subtitle: 'Native Kotlin + Jetpack Compose + Media3 Android app with background Foreground Service compression, ready to build into an APK on GitHub Actions.',
      stackTitle: 'Android Mobile Architecture',
      setupTitle: 'GitHub Actions APK Build',
      testsTitle: 'Engine Verification Suite',
      codeBrowserTitle: 'Android Source Files (/android-app)',
      copyFile: 'Copy Code',
      copied: 'Copied',
    },
    categoryNames: {
      Videos: 'Videos',
      Audio: 'Audio',
      Images: 'Images',
      Documents: 'Documents',
      'Archives & Executables': 'Archives & Executables',
      Others: 'Others',
    },
    actionNames: {
      Move: 'Move',
      'Copy & Verify': 'Copy & Verify',
      'Delete Duplicate': 'Delete Duplicate',
      'Delete Low-Quality Image': 'Delete Low-Quality Image',
    },
    keepRules: {
      oldest: 'Keep Oldest Modified',
      newest: 'Keep Newest Modified',
      preferred_path: 'Keep Preferred Folder/Drive',
      shortest_path: 'Keep Shortest Path',
    },
  },
  ar: {
    brand: 'مسار — تطبيق الهاتف',
    nav: {
      scan: 'فحص الهاتف',
      categories: 'الوسائط',
      duplicates: 'المكرر والمتشابه',
      quality: 'فرز الجودة',
      compress: 'ضغط الفيديو',
      lock: 'القفل والخزنة',
      queue: 'السلة والسجل',
      desktop: 'نسخة الهاتف APK',
    },
    controls: {
      language: 'English',
      darkMode: 'الوضع الداكن',
      lightMode: 'الوضع الفاتح',
      dryRunLabel: 'المعاينة الآمنة',
      dryRunOn: 'تطبيق أندرويد للهاتف',
      dryRunOff: 'تنفيذ فعلي',
      startScan: 'فحص ملفات الهاتف',
      pauseScan: 'إيقاف مؤقت',
      resumeScan: 'استئناف',
      cancelScan: 'إلغاء',
      pickLocalFolder: 'اختيار مجلد من الهاتف',
      resetWorkspace: 'إعادة ضبط',
      buildActionPlan: 'إنشاء الخطة',
      approveSelected: 'تحديد',
      approveAll: 'تحديد الكل',
      rejectSelected: 'استبعاد',
      uncheckAll: 'إلغاء التحديد',
      executeApproved: 'نقل للسلة',
      simulateDryRun: 'معاينة',
      downloadDesktopZip: 'تحميل مشروع الأندرويد (.zip)',
      runUnitTests: 'تشغيل اختبارات التحقق',
    },
    scan: {
      title: 'فحص ذاكرة الهاتف',
      subtitle: 'اختر مجلدات الهاتف مثل DCIM وMovies والصور لفحصها وتنظيفها.',
      drivesHeader: 'مجلدات الهاتف',
      exclusionsHeader: 'المجلدات المحمية',
      addExclusionPlaceholder: 'أضف مجلداً للاستثناء',
      addButton: 'إضافة',
      destinationHeader: 'إعدادات التنظيم',
      destinationRootLabel: 'مجلد الحفظ',
      structureLabel: 'هيكل الحفظ',
      structureCategory: 'المجلد / النوع',
      structureCategoryExt: 'المجلد / النوع / الامتداد',
      structureCategoryDate: 'المجلد / النوع / الشهر',
      keepRuleLabel: 'قاعدة الاحتفاظ بالأصل',
      preferredPathLabel: 'المسار المفضّل',
      progressScanned: 'تم فحص',
      progressSkipped: 'المستثنى',
      progressElapsed: 'الوقت',
      progressEta: 'المتبقي',
      progressCurrent: 'الملف الحالي',
      localFolderHint: 'يمكنك اختيار أي مجلد من هاتفك لفحص المكرر والصور الضعيفة.',
    },
    categories: {
      title: 'تصنيف وسائط الهاتف',
      subtitle: 'فرز الفيديوهات والصور حسب النوع.',
      searchPlaceholder: 'ابحث باسم الملف...',
      all: 'الكل',
      colName: 'الاسم',
      colCategory: 'النوع',
      colSize: 'الحجم',
      colSourcePath: 'المسار على الهاتف',
      colTargetPreview: 'مسار الحفظ',
    },
    duplicates: {
      title: 'فرز المكرر والمتشابه بالصور المصغرة',
      subtitle: 'يكشف الملفات المكررة 100% والمتشابهة في الصور والفيديو مع عرض الصور المصغرة.',
      stage1: 'المرحلة 1 · مطابقة الحجم',
      stage2: 'المرحلة 2 · بصمة SHA-256 + التشابه',
      groupsFound: 'المجموعات المكتشفة',
      reclaimableSpace: 'المساحة الممكن توفيرها',
      keepRuleSelector: 'قاعدة الاحتفاظ',
      masterCopy: 'الأصلية (حفظ)',
      duplicateCandidate: 'مكرر / متشابه',
      makeMaster: 'احتفظ بهذه',
      noDuplicates: 'لا توجد ملفات مكررة أو متشابهة.',
    },
    quality: {
      title: 'فرز الصور والفيديوهات ضعيفة الجودة',
      subtitle: 'يرتب الصور والفيديوهات حسب الوضوح والدقة والحجم لاكتشاف المقاطع واللقطات الضعيفة.',
      minWidth: 'أقل عرض (بكسل)',
      minHeight: 'أقل ارتفاع (بكسل)',
      minSharpness: 'أقل حدة',
      minSizeKb: 'أقل حجم (ك.ب)',
      reanalyze: 'إعادة الفحص',
      flaggedCount: 'جودة ضعيفة',
      passedCount: 'جودة عالية',
      sharpnessScore: 'درجة الحدة',
      dimensions: 'الأبعاد',
      fileSize: 'الحجم',
      aspectRatio: 'النسبة',
      sideBySideTitle: 'المعاينة المقارنة',
      flaggedPreview: 'الملف المحدد',
      referencePreview: 'مرجع عالي الجودة',
      verdictFlagged: 'جودة ضعيفة',
      verdictHealthy: 'واضحة وعالية الدقة',
      selectPrompt: 'اختر صورة لمعاينة التفاصيل.',
    },
    queue: {
      title: 'سلة .MasarTrash والسجل',
      subtitle: 'نقل الملفات غير المرغوبة بأمان إلى سلة الهاتف.',
      zeroUnapprovedBanner: 'الحماية مفعّلة',
      deletionTargetLabel: 'وجهة النقل',
      recycleBinDefault: 'سلة .MasarTrash على الهاتف',
      permanentDelete: 'حذف نهائي',
      permanentWarning: 'الحذف النهائي لا يمكن التراجع عنه.',
      colApprove: 'تحديد',
      colAction: 'العملية',
      colSource: 'المصدر',
      colTarget: 'الوجهة',
      colSize: 'الحجم',
      colReason: 'السبب',
      modalTitle: 'تأكيد العملية',
      modalDryRunNote: 'وضع المعاينة مفعّل.',
      modalLiveNote: 'سيتم تنفيذ النقل للملفات المحددة.',
      modalConfirmBtn: 'تأكيد',
      modalCancelBtn: 'إلغاء',
      logTitle: 'سجل العمليات',
      undoBtn: 'تراجع',
      rolledBackLabel: 'تمت الاستعادة',
      emptyQueue: 'لا توجد عناصر.',
      emptyLogs: 'لا توجد عمليات بعد.',
    },
    desktop: {
      title: 'تطبيق الهاتف أندرويد (APK)',
      subtitle: 'مشروع أندرويد أصلي بـ Kotlin وJetpack Compose وMedia3 مع خدمة ضغط في الخلفية — جاهز للبناء على GitHub كملف APK للهاتف.',
      stackTitle: 'مكونات تطبيق الهاتف',
      setupTitle: 'بناء ملف APK على GitHub Actions',
      testsTitle: 'اختبارات التحقق',
      codeBrowserTitle: 'ملفات تطبيق الأندرويد (/android-app)',
      copyFile: 'نسخ الكود',
      copied: 'تم النسخ',
    },
    categoryNames: {
      Videos: 'فيديوهات',
      Audio: 'صوتيات',
      Images: 'صور',
      Documents: 'مستندات',
      'Archives & Executables': 'أرشيفات وتنفيذيات',
      Others: 'ملفات أخرى',
    },
    actionNames: {
      Move: 'نقل',
      'Copy & Verify': 'نسخ وتحقق SHA-256',
      'Delete Duplicate': 'حذف مكرر',
      'Delete Low-Quality Image': 'حذف صورة منخفضة الجودة',
    },
    keepRules: {
      oldest: 'الاحتفاظ بالأقدم تعديلاً',
      newest: 'الاحتفاظ بالأحدث تعديلاً',
      preferred_path: 'الاحتفاظ بالمجلد/القرص المفضّل',
      shortest_path: 'الاحتفاظ بأقصر مسار',
    },
  },
};
