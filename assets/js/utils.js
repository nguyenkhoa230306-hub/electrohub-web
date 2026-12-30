/**
 * ElectroHub - Utilities, Partitions/Subjects Registry, Vietnamese Normalization & XSS Protection
 * Tập trung hỗ trợ các định dạng tài liệu học tập & văn phòng thông dụng:
 * PDF, Word (.docx), Excel (.xlsx, .csv), PowerPoint (.pptx), Hình ảnh (.png, .jpg, .webp, .svg), Văn bản (.txt, .md)
 */

export const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // Giới hạn 25 MB của GitHub Contents API
export const MAX_LOCAL_FILE_SIZE_BYTES = 150 * 1024 * 1024; // Giới hạn an toàn 150 MB khi lưu trực tiếp IndexedDB

export const DOC_TYPES = {
  'bai-giang': 'Bài giảng',
  'bai-tap': 'Bài tập',
  'de-thi': 'Đề thi',
  'bao-cao': 'Báo cáo',
  'mo-phong': 'Tài liệu tham khảo'
};

export const PARTITION_ICONS = {
  folder: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`,
  bolt: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
  chip: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"></rect><rect x="9" y="9" width="6" height="6"></rect><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"></path></svg>`,
  wave: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12h4l2-4 3 8 3-8 2 4h6"></path><circle cx="12" cy="19" r="2"></circle></svg>`,
  book: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`
};

export const DEFAULT_SUBJECTS = [
  {
    id: 'co-so-dien-tu-cong-suat',
    name: 'Cơ sở Điện tử Công suất',
    description: 'Biến đổi AC-DC, DC-DC, nghịch lưu và linh kiện bán dẫn công suất SCR, IGBT, MOSFET.',
    iconSvg: PARTITION_ICONS.bolt,
    isCustom: false
  },
  {
    id: 'mach-dien',
    name: 'Mạch điện',
    description: 'Định luật Kirchhoff, mạch xác lập điều hòa số phức, mạch ba pha và quá trình quá độ.',
    iconSvg: PARTITION_ICONS.wave,
    isCustom: false
  },
  {
    id: 'dien-tu-tuong-tu',
    name: 'Điện tử tương tự',
    description: 'Diode, phân cực BJT/FET, khuếch đại vi sai, hồi tiếp và mạch khuếch đại thuật toán Op-Amp.',
    iconSvg: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 19 12 5 20 5 4"></polygon><line x1="2" y1="8" x2="5" y2="8"></line><line x1="2" y1="16" x2="5" y2="16"></line><line x1="19" y1="12" x2="22" y2="12"></line></svg>`,
    isCustom: false
  },
  {
    id: 'ky-thuat-so',
    name: 'Kỹ thuật số',
    description: 'Đại số Boole, bìa Karnaugh, cổng logic, mạch tổ hợp, Flip-Flop và máy trạng thái hữu hạn.',
    iconSvg: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17h4V7h5v10h5V7h4"></path></svg>`,
    isCustom: false
  },
  {
    id: 'vi-xu-ly',
    name: 'Vi xử lý',
    description: 'Kiến trúc vi điều khiển, tài liệu hướng dẫn thanh ghi, ngắt, Timer, PWM và giao tiếp ngoại vi.',
    iconSvg: PARTITION_ICONS.chip,
    isCustom: false
  },
  {
    id: 'giai-tich',
    name: 'Giải tích',
    description: 'Chuỗi Fourier, phép biến đổi Laplace và phương trình vi phân ứng dụng trong phân tích tín hiệu.',
    iconSvg: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 4a2 2 0 0 0-2 2l-4 12a2 2 0 0 1-2 2"></path><line x1="7" y1="12" x2="15" y2="12"></line></svg>`,
    isCustom: false
  },
  {
    id: 'dieu-khien-tu-dong',
    name: 'Điều khiển tự động',
    description: 'Hàm truyền đạt, khảo sát ổn định Routh-Hurwitz, giản đồ Bode và thiết kế bộ điều khiển PID.',
    iconSvg: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9"></path></svg>`,
    isCustom: false
  },
  {
    id: 'truong-dien-tu',
    name: 'Trường điện từ',
    description: 'Hệ phương trình Maxwell, trường tĩnh điện, từ trường dừng, ống dẫn sóng và sóng điện từ.',
    iconSvg: `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12a10 10 0 0 1 20 0"></path><path d="M6 12a6 6 0 0 1 12 0"></path><circle cx="12" cy="14" r="2"></circle></svg>`,
    isCustom: false
  }
];

export function getSubjectById(subjectId, allPartitions = DEFAULT_SUBJECTS) {
  const found = allPartitions.find((s) => s.id === subjectId);
  if (found) {
    return {
      ...found,
      iconSvg: found.iconSvg || PARTITION_ICONS[found.iconKey] || PARTITION_ICONS.folder
    };
  }
  return {
    id: subjectId || 'khac',
    name: subjectId || 'Phân vùng khác',
    description: '',
    iconSvg: PARTITION_ICONS.folder,
    isCustom: true
  };
}

export function slugifyVietnamese(value) {
  const slug = String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `phan-vung-${Date.now()}`;
}

export function escapeHTML(value) {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeVietnamese(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[-_/.,()+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeFileName(rawName) {
  const base = String(rawName ?? 'tai-lieu.txt')
    .split(/[\\/]/)
    .pop()
    .trim();
  const cleaned = base
    .replace(/\.\.+/g, '.')
    .replace(/[<>:"|?*\x00-\x1F]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'tai-lieu.txt';
}

export function getFileExtension(fileName) {
  const clean = String(fileName ?? '').trim();
  const idx = clean.lastIndexOf('.');
  if (idx <= 0 || idx === clean.length - 1) return 'file';
  return clean.slice(idx + 1).toLowerCase();
}

export function getMimeTypeForExt(ext) {
  const map = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
    txt: 'text/plain;charset=utf-8',
    md: 'text/markdown;charset=utf-8',
    csv: 'text/csv;charset=utf-8',
    tsv: 'text/tab-separated-values;charset=utf-8'
  };
  return map[String(ext || '').toLowerCase()] || 'application/octet-stream';
}

export function formatBytes(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateVN(isoDate) {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate));
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return String(isoDate);
}

export function resolveSafeDocUrl(doc) {
  if (doc && typeof doc.blobUrl === 'string' && doc.blobUrl.startsWith('blob:')) {
    return doc.blobUrl;
  }
  if (doc && typeof doc.remoteDownloadUrl === 'string' && doc.remoteDownloadUrl.startsWith('https://raw.githubusercontent.com/')) {
    return doc.remoteDownloadUrl;
  }
  const rawPath = String(doc?.previewPath || doc?.filePath || '').trim();
  if (!rawPath || rawPath.includes('..') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawPath) || rawPath.startsWith('//')) {
    return '#';
  }
  const cleanRelative = rawPath.replace(/^\/+/, '');
  return `./${cleanRelative.split('/').map(encodeURIComponent).join('/')}`;
}

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

export function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(String(str ?? ''));
  return arrayBufferToBase64(bytes.buffer);
}

export function base64ToUtf8(b64) {
  const clean = String(b64 ?? '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}
