/**
 * ElectroHub – Main Application Controller
 * - Các phân vùng môn học khởi tạo trống (không chứa tài liệu mẫu).
 * - Chỉ duy nhất Chủ sở hữu website (nguyenkhoa230306-hub) sau khi đăng nhập mới có quyền
 *   tạo/xóa phân vùng, tải tài liệu lên, chỉnh sửa hoặc xóa tài liệu.
 * - Hỗ trợ đọc trực tiếp PDF, Word (.docx), Excel (.xlsx, .csv), PowerPoint (.pptx), Ảnh & Văn bản
 *   ngay trên trình duyệt mà không cần tải về máy (kể cả từ kho GitHub Private khi chủ web đăng nhập).
 */

import {
  DOC_TYPES,
  MAX_FILE_SIZE_BYTES,
  PARTITION_ICONS,
  escapeHTML,
  formatBytes,
  formatDateVN,
  getFileExtension,
  getMimeTypeForExt,
  getSubjectById,
  normalizeVietnamese,
  resolveSafeDocUrl,
  sanitizeFileName,
  slugifyVietnamese
} from './utils.js';

import { cleanupPreviewResources, renderDocumentPreview } from './preview.js';

import {
  DEFAULT_REPO,
  WEBSITE_OWNER,
  clearApiLogs,
  connectOwnerGitHubSession,
  createPartitionWithApi,
  deleteDocumentWithApi,
  deletePartitionWithApi,
  fetchRemoteManifest,
  fetchRepoFileArrayBuffer,
  getOwnerSession,
  logoutOwnerSession,
  normalizeManifestData,
  onApiLogChange,
  updateDocumentWithApi,
  uploadDocumentWithApi
} from './github-api.js';

const state = {
  customPartitions: [],
  documents: [],
  searchQuery: '',
  selectedSubject: 'all',
  selectedType: 'all',
  sortOrder: 'newest',
  selectedUploadFile: null,
  currentPreviewDoc: null,
  currentImageZoom: 100,
  currentImageRotation: 0,
  pendingDeleteId: null,
  selectPartitionOnCreate: false
};

function getAllPartitions() {
  return [...state.customPartitions];
}

function clearInMemoryVaultData() {
  for (const d of state.documents) {
    if (d.blobUrl) {
      try {
        URL.revokeObjectURL(d.blobUrl);
      } catch {
        // ignore
      }
    }
  }
  state.customPartitions = [];
  state.documents = [];
}

/* ==========================================================================
   DOM References
   ========================================================================== */
const dom = {
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  themeToggleText: document.getElementById('theme-toggle-text'),
  mobileMenuBtn: document.getElementById('mobile-menu-btn'),
  mainNav: document.getElementById('main-nav'),
  navUploadLink: document.getElementById('nav-upload-link'),

  ownerLoginOpenBtn: document.getElementById('owner-login-open-btn'),
  ownerHeaderBar: document.getElementById('owner-header-bar'),
  headerOwnerLabel: document.getElementById('header-owner-label'),
  headerLogoutBtn: document.getElementById('header-logout-btn'),

  heroSearchForm: document.getElementById('hero-search-form'),
  heroSearchInput: document.getElementById('hero-search-input'),
  heroSearchClear: document.getElementById('hero-search-clear'),
  heroUploadCta: document.getElementById('hero-upload-cta'),

  subjectsGrid: document.getElementById('subjects-grid'),
  resetSubjectBtn: document.getElementById('reset-subject-btn'),
  openPartitionModalBtn: document.getElementById('open-partition-modal-btn'),

  totalDocsBadge: document.getElementById('total-docs-badge'),
  librarySearchInput: document.getElementById('library-search-input'),
  filterSubject: document.getElementById('filter-subject'),
  filterType: document.getElementById('filter-type'),
  sortOrder: document.getElementById('sort-order'),
  typePills: document.getElementById('type-pills'),
  resultsCountText: document.getElementById('results-count-text'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),
  partitionSubfolders: document.getElementById('partition-subfolders'),
  documentsGrid: document.getElementById('documents-grid'),
  emptyState: document.getElementById('empty-state'),
  emptyStateTitle: document.getElementById('empty-state-title'),
  emptyStateDesc: document.getElementById('empty-state-desc'),
  emptyOwnerLoginBtn: document.getElementById('empty-owner-login-btn'),
  emptyResetBtn: document.getElementById('empty-reset-btn'),
  emptyOwnerUploadBtn: document.getElementById('empty-owner-upload-btn'),

  uploadSection: document.getElementById('upload-section'),
  uploadForm: document.getElementById('upload-form'),
  dropZone: document.getElementById('drop-zone'),
  uploadFileInput: document.getElementById('upload-file-input'),
  dropZonePrompt: document.getElementById('drop-zone-prompt'),
  selectedFileCard: document.getElementById('selected-file-card'),
  selectedFileExt: document.getElementById('selected-file-ext'),
  selectedFileName: document.getElementById('selected-file-name'),
  selectedFileSize: document.getElementById('selected-file-size'),
  removeFileBtn: document.getElementById('remove-file-btn'),

  uploadAlert: document.getElementById('upload-alert'),
  uploadAlertMessage: document.getElementById('upload-alert-message'),
  overwriteConfirmWrap: document.getElementById('overwrite-confirm-wrap'),
  confirmOverwriteCheckbox: document.getElementById('confirm-overwrite-checkbox'),

  uploadTitle: document.getElementById('upload-title'),
  uploadSubject: document.getElementById('upload-subject'),
  uploadAddPartitionBtn: document.getElementById('upload-add-partition-btn'),
  uploadType: document.getElementById('upload-type'),
  uploadDescription: document.getElementById('upload-description'),
  commitPathPreview: document.getElementById('commit-path-preview'),
  uploadSubmitBtn: document.getElementById('upload-submit-btn'),
  uploadSubmitLabel: document.getElementById('upload-submit-label'),

  sessionOwnerDisplay: document.getElementById('session-owner-display'),
  sessionRepoDisplay: document.getElementById('session-repo-display'),
  sessionBranchDisplay: document.getElementById('session-branch-display'),
  adminLogoutBtn: document.getElementById('admin-logout-btn'),
  apiLogList: document.getElementById('api-log-list'),
  clearApiLogBtn: document.getElementById('clear-api-log-btn'),

  ownerAuthModal: document.getElementById('owner-auth-modal'),
  ownerAuthCloseBtn: document.getElementById('owner-auth-close-btn'),
  ownerAuthCancelBtn: document.getElementById('owner-auth-cancel-btn'),
  adminLoginForm: document.getElementById('admin-login-form'),
  ghOwner: document.getElementById('gh-owner'),
  ghRepo: document.getElementById('gh-repo'),
  ghBranch: document.getElementById('gh-branch'),
  ghToken: document.getElementById('gh-token'),
  adminConnectBtn: document.getElementById('admin-connect-btn'),

  partitionModal: document.getElementById('partition-modal'),
  partitionForm: document.getElementById('partition-form'),
  partitionNameInput: document.getElementById('partition-name-input'),
  partitionIconSelect: document.getElementById('partition-icon-select'),
  partitionDescInput: document.getElementById('partition-desc-input'),
  partitionSlugPreview: document.getElementById('partition-slug-preview'),
  partitionSaveBtn: document.getElementById('partition-save-btn'),
  partitionCloseBtn: document.getElementById('partition-close-btn'),
  partitionCancelBtn: document.getElementById('partition-cancel-btn'),

  previewModal: document.getElementById('preview-modal'),
  previewModalContainer: document.getElementById('preview-modal-container'),
  previewFormatBadge: document.getElementById('preview-format-badge'),
  previewSubjectBadge: document.getElementById('preview-subject-badge'),
  previewModalTitle: document.getElementById('preview-modal-title'),
  previewZoomControls: document.getElementById('preview-zoom-controls'),
  zoomOutBtn: document.getElementById('zoom-out-btn'),
  zoomInBtn: document.getElementById('zoom-in-btn'),
  zoomResetBtn: document.getElementById('zoom-reset-btn'),
  rotateImgBtn: document.getElementById('rotate-img-btn'),
  zoomLevelText: document.getElementById('zoom-level-text'),
  previewFullscreenBtn: document.getElementById('preview-fullscreen-btn'),
  previewDownloadBtn: document.getElementById('preview-download-btn'),
  previewCloseBtn: document.getElementById('preview-close-btn'),
  previewModalBody: document.getElementById('preview-modal-body'),

  editModal: document.getElementById('edit-modal'),
  editForm: document.getElementById('edit-form'),
  editDocId: document.getElementById('edit-doc-id'),
  editTitle: document.getElementById('edit-title'),
  editSubject: document.getElementById('edit-subject'),
  editType: document.getElementById('edit-type'),
  editDescription: document.getElementById('edit-description'),
  editCloseBtn: document.getElementById('edit-close-btn'),
  editCancelBtn: document.getElementById('edit-cancel-btn'),
  editSaveBtn: document.getElementById('edit-save-btn'),

  deleteModal: document.getElementById('delete-modal'),
  deleteDocTitle: document.getElementById('delete-doc-title'),
  deleteDocPath: document.getElementById('delete-doc-path'),
  deleteCloseBtn: document.getElementById('delete-close-btn'),
  deleteCancelBtn: document.getElementById('delete-cancel-btn'),
  deleteConfirmBtn: document.getElementById('delete-confirm-btn'),

  toastContainer: document.getElementById('toast-container')
};

/* ==========================================================================
   Toast & Theme
   ========================================================================== */
function showToast(message, variant = 'info') {
  const el = document.createElement('div');
  el.className = `toast toast-${variant}`;
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function syncThemeLabel() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  dom.themeToggleText.textContent = current === 'dark' ? 'Sáng' : 'Tối';
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem('electrohub-theme', next);
  } catch {
    // ignore
  }
  syncThemeLabel();
}

/* ==========================================================================
   File Download Helper (Supports both Public Pages & Private Repo via Owner Token)
   ========================================================================== */
async function triggerDocumentDownload(doc) {
  if (!doc) return;
  const session = getOwnerSession();

  try {
    if (typeof doc.blobUrl === 'string' && doc.blobUrl.startsWith('blob:')) {
      const a = document.createElement('a');
      a.href = doc.blobUrl;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }

    if (session && doc.filePath) {
      const buf = await fetchRepoFileArrayBuffer(session, doc.filePath);
      const ext = doc.format || getFileExtension(doc.fileName);
      const blob = new Blob([buf], { type: getMimeTypeForExt(ext) });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return;
    }

    const safeUrl = resolveSafeDocUrl(doc);
    const a = document.createElement('a');
    a.href = safeUrl;
    a.download = doc.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    showToast(err.message || 'Không thể tải tệp về máy.', 'error');
  }
}

/* ==========================================================================
   Partitions & Library Rendering
   ========================================================================== */
function populateSubjectDropdowns(preferredUploadSubject = null) {
  const all = getAllPartitions();
  const prevUpload = preferredUploadSubject || dom.uploadSubject.value || all[0]?.id || '';
  const prevEdit = dom.editSubject.value || all[0]?.id || '';

  const optionsHtml = all
    .map((s) => `<option value="${escapeHTML(s.id)}">${escapeHTML(s.name)}</option>`)
    .join('');

  dom.filterSubject.innerHTML = `<option value="all">Tất cả phân vùng</option>${optionsHtml}`;

  if (all.length === 0) {
    const emptyOpt = '<option value="">-- Hãy tạo phân vùng trước --</option>';
    dom.uploadSubject.innerHTML = emptyOpt;
    dom.editSubject.innerHTML = emptyOpt;
    dom.uploadSubject.disabled = true;
    dom.editSubject.disabled = true;
  } else {
    dom.uploadSubject.disabled = false;
    dom.editSubject.disabled = false;
    dom.uploadSubject.innerHTML = optionsHtml;
    dom.editSubject.innerHTML = optionsHtml;
    dom.uploadSubject.value = all.some((s) => s.id === prevUpload) ? prevUpload : all[0].id;
    dom.editSubject.value = all.some((s) => s.id === prevEdit) ? prevEdit : all[0].id;
  }

  if (state.selectedSubject !== 'all' && !all.some((s) => s.id === state.selectedSubject)) {
    state.selectedSubject = 'all';
  }
  dom.filterSubject.value = state.selectedSubject;
}

function renderSubjectsGrid() {
  const isOwner = Boolean(getOwnerSession());
  const all = getAllPartitions();
  const counts = {};
  for (const doc of state.documents) {
    counts[doc.subject] = (counts[doc.subject] || 0) + 1;
  }

  const cardsHtml = all
    .map((subj) => {
      const count = counts[subj.id] || 0;
      const isActive = state.selectedSubject === subj.id;
      const iconHtml = subj.iconSvg || PARTITION_ICONS[subj.iconKey] || PARTITION_ICONS.folder;

      return `
        <div
          class="subject-card${isActive ? ' active' : ''}"
          data-subject-id="${escapeHTML(subj.id)}"
          role="listitem"
          tabindex="0"
          aria-pressed="${isActive ? 'true' : 'false'}"
        >
          <div class="subject-card-top">
            <span class="subject-icon-box" aria-hidden="true">${iconHtml}</span>
            <div style="display:flex;align-items:center;">
              <span class="subject-count-pill">${count} tài liệu</span>
              ${
                isOwner && subj.isCustom
                  ? `<button type="button" class="partition-delete-btn" data-delete-partition="${escapeHTML(subj.id)}" title="Xóa phân vùng này" aria-label="Xóa phân vùng ${escapeHTML(subj.name)}">×</button>`
                  : ''
              }
            </div>
          </div>
          <h3 class="subject-name">${escapeHTML(subj.name)}</h3>
          <p class="subject-desc">${escapeHTML(subj.description || 'Phân vùng lưu trữ học liệu.')}</p>
          ${subj.isCustom ? '<span class="partition-custom-tag">Phân vùng riêng</span>' : ''}
        </div>
      `;
    })
    .join('');

  const addTileHtml = isOwner
    ? `
    <button type="button" class="subject-card subject-card-add" id="grid-add-partition-tile">
      <span class="subject-icon-box" aria-hidden="true" style="margin-bottom:10px;">
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      </span>
      <h3 class="subject-name">+ Tạo phân vùng mới</h3>
      <p class="subject-desc">Thêm thư mục môn học hoặc học kỳ của riêng bạn</p>
    </button>
  `
    : '';

  if (all.length === 0 && !isOwner) {
    dom.subjectsGrid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1; margin: 0;">
        <div class="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
            <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
          </svg>
        </div>
        <h3>Các phân vùng đang ở chế độ Riêng tư</h3>
        <p>Đăng nhập quyền Chủ sở hữu để xem hoặc tự tạo các phân vùng lưu trữ của bạn.</p>
      </div>
    `;
  } else {
    dom.subjectsGrid.innerHTML = `${cardsHtml}${addTileHtml}`;
  }
  dom.resetSubjectBtn.hidden = state.selectedSubject === 'all';
}

function getFilteredDocuments() {
  const allPartitions = getAllPartitions();
  const queryNorm = normalizeVietnamese(state.searchQuery);
  const queryTokens = queryNorm ? queryNorm.split(' ').filter(Boolean) : [];

  const filtered = state.documents.filter((doc) => {
    if (state.selectedSubject !== 'all' && doc.subject !== state.selectedSubject) return false;
    if (state.selectedType !== 'all' && doc.type !== state.selectedType) return false;
    if (queryTokens.length > 0) {
      const subjName = getSubjectById(doc.subject, allPartitions).name;
      const typeName = DOC_TYPES[doc.type] || doc.type;
      const haystack = normalizeVietnamese(
        `${doc.title} ${doc.description} ${subjName} ${typeName} ${doc.fileName} ${doc.format}`
      );
      return queryTokens.every((tok) => haystack.includes(tok));
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (state.sortOrder === 'oldest') return String(a.uploadedAt).localeCompare(String(b.uploadedAt));
    if (state.sortOrder === 'title-asc') return String(a.title).localeCompare(String(b.title), 'vi');
    return String(b.uploadedAt).localeCompare(String(a.uploadedAt));
  });

  return filtered;
}

function renderPartitionSubfolders() {
  if (state.selectedSubject === 'all' || !getOwnerSession()) {
    dom.partitionSubfolders.hidden = true;
    dom.partitionSubfolders.innerHTML = '';
    return;
  }

  const docsInPart = state.documents.filter((d) => d.subject === state.selectedSubject);
  if (docsInPart.length === 0) {
    dom.partitionSubfolders.hidden = true;
    dom.partitionSubfolders.innerHTML = '';
    return;
  }

  const typeCounts = {};
  for (const d of docsInPart) {
    typeCounts[d.type] = (typeCounts[d.type] || 0) + 1;
  }

  const orderedTypes = ['de-thi', 'bai-giang', 'bai-tap', 'bai-tap-lon', 'bao-cao', 'mo-phong'];
  const activeTypes = orderedTypes.filter((t) => (typeCounts[t] || 0) > 0);
  if (activeTypes.length <= 1) {
    dom.partitionSubfolders.hidden = true;
    dom.partitionSubfolders.innerHTML = '';
    return;
  }

  const folderIcon = `<svg class="subfolder-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>`;

  const allCard = `
    <button type="button" class="subfolder-card${state.selectedType === 'all' ? ' active' : ''}" data-subfolder-type="all">
      <span class="subfolder-card-left">${folderIcon}<span class="subfolder-name">Tất cả mục</span></span>
      <span class="subfolder-count">${docsInPart.length}</span>
    </button>
  `;

  const typeCards = activeTypes
    .map(
      (t) => `
      <button type="button" class="subfolder-card${state.selectedType === t ? ' active' : ''}" data-subfolder-type="${escapeHTML(t)}">
        <span class="subfolder-card-left">${folderIcon}<span class="subfolder-name">${escapeHTML(DOC_TYPES[t] || t)}</span></span>
        <span class="subfolder-count">${typeCounts[t]}</span>
      </button>
    `
    )
    .join('');

  dom.partitionSubfolders.innerHTML = `${allCard}${typeCards}`;
  dom.partitionSubfolders.hidden = false;
}

function renderDocumentsLibrary() {
  renderPartitionSubfolders();
  const allPartitions = getAllPartitions();
  const isOwner = Boolean(getOwnerSession());
  const filtered = getFilteredDocuments();
  const total = state.documents.length;

  dom.totalDocsBadge.textContent = `${total} tài liệu`;
  dom.resultsCountText.textContent = `Đang hiển thị ${filtered.length} / ${total} tài liệu`;

  const isFiltered =
    state.selectedSubject !== 'all' ||
    state.selectedType !== 'all' ||
    state.searchQuery.trim().length > 0;
  dom.clearFiltersBtn.hidden = !isFiltered;
  dom.heroSearchClear.hidden = state.searchQuery.length === 0;

  dom.filterSubject.value = state.selectedSubject;
  dom.filterType.value = state.selectedType;
  for (const btn of dom.typePills.querySelectorAll('.type-pill')) {
    btn.classList.toggle('active', btn.dataset.type === state.selectedType);
  }

  if (filtered.length === 0) {
    dom.documentsGrid.innerHTML = '';
    dom.emptyState.hidden = false;

    if (!isOwner) {
      dom.emptyStateTitle.textContent = 'Kho tài liệu đang ở chế độ Riêng tư';
      dom.emptyStateDesc.textContent =
        'Toàn bộ tài liệu được lưu trong kho GitHub Private của chủ sở hữu. Vui lòng đăng nhập quyền Chủ web để mở khóa xem và tải tài liệu lên.';
      dom.emptyOwnerLoginBtn.hidden = false;
      dom.emptyResetBtn.hidden = true;
      dom.emptyOwnerUploadBtn.hidden = true;
      return;
    }

    dom.emptyOwnerLoginBtn.hidden = true;
    const subjLabel =
      state.selectedSubject !== 'all'
        ? `Phân vùng "${getSubjectById(state.selectedSubject, allPartitions).name}"`
        : 'Kho lưu trữ';

    dom.emptyStateTitle.textContent = isFiltered
      ? `${subjLabel} hiện chưa có tài liệu phù hợp`
      : 'Các phân vùng hiện đang trống';

    dom.emptyStateDesc.textContent =
      'Bạn đã mở khóa kho lưu trữ Private. Hãy bấm nút bên dưới để tạo phân vùng mới hoặc tải tài liệu đầu tiên lên.';

    dom.emptyResetBtn.hidden = !isFiltered;
    dom.emptyOwnerUploadBtn.hidden = false;
    return;
  }

  dom.emptyState.hidden = true;

  dom.documentsGrid.innerHTML = filtered
    .map((doc) => {
      const subj = getSubjectById(doc.subject, allPartitions);
      const typeLabel = DOC_TYPES[doc.type] || doc.type;
      const extLabel = (doc.format || getFileExtension(doc.fileName)).toUpperCase();

      return `
        <article class="doc-card" data-doc-id="${escapeHTML(doc.id)}">
          <div>
            <div class="doc-card-badges">
              <span class="badge badge-type-${escapeHTML(doc.type)}">${escapeHTML(typeLabel)}</span>
              <span class="badge badge-format">${escapeHTML(extLabel)}</span>
            </div>

            <button
              type="button"
              class="doc-title-btn"
              data-action="preview"
              data-doc-id="${escapeHTML(doc.id)}"
              title="Bấm để mở đọc trực tiếp trên web"
            >
              ${escapeHTML(doc.title)}
            </button>
            <div class="doc-subject-line">${escapeHTML(subj.name)}</div>
            <p class="doc-desc">${escapeHTML(doc.description || 'Tài liệu học tập ngành Điện - Điện tử.')}</p>
          </div>

          <div>
            <div class="doc-meta-bar">
              <span>Ngày đăng: ${escapeHTML(formatDateVN(doc.uploadedAt))}</span>
              <span>${escapeHTML(formatBytes(doc.sizeBytes))}</span>
            </div>

            <div class="doc-actions">
              <button
                type="button"
                class="btn btn-primary btn-sm btn-preview"
                data-action="preview"
                data-doc-id="${escapeHTML(doc.id)}"
              >
                Xem trên web
              </button>
              <button
                type="button"
                class="btn btn-outline btn-sm btn-download"
                data-action="download"
                data-doc-id="${escapeHTML(doc.id)}"
                title="Tải tệp về máy tính"
              >
                Tải về
              </button>
              ${
                isOwner
                  ? `
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  data-action="edit"
                  data-doc-id="${escapeHTML(doc.id)}"
                  title="Chỉnh sửa thông tin"
                >
                  Sửa
                </button>
                <button
                  type="button"
                  class="btn btn-danger-outline btn-sm"
                  data-action="delete"
                  data-doc-id="${escapeHTML(doc.id)}"
                  title="Xóa tài liệu"
                >
                  Xóa
                </button>
              `
                  : ''
              }
            </div>
          </div>
        </article>
      `;
    })
    .join('');
}

function updateAllViews() {
  populateSubjectDropdowns();
  renderSubjectsGrid();
  renderDocumentsLibrary();
  validateSelectedUploadFile();
}

/* ==========================================================================
   Owner Session UI & Upload Validation
   ========================================================================== */
function syncOwnerSessionUI() {
  const session = getOwnerSession();
  const isOwner = Boolean(session);

  dom.ghOwner.value = WEBSITE_OWNER;
  if (!dom.ghRepo.value) {
    dom.ghRepo.value = DEFAULT_REPO;
  }

  // Ẩn toàn bộ công cụ tải lên & tạo phân vùng đối với người xem không phải chủ sở hữu
  dom.ownerLoginOpenBtn.hidden = isOwner;
  dom.ownerHeaderBar.hidden = !isOwner;
  dom.navUploadLink.hidden = !isOwner;
  dom.heroUploadCta.hidden = !isOwner;
  dom.openPartitionModalBtn.hidden = !isOwner;
  dom.uploadSection.hidden = !isOwner;

  if (isOwner) {
    dom.headerOwnerLabel.textContent = `Chủ web: ${session.owner}`;
    dom.sessionOwnerDisplay.textContent = session.owner;
    dom.sessionRepoDisplay.textContent = `${session.repo}${session.isPrivateRepo ? ' (Private)' : ''}`;
    dom.sessionBranchDisplay.textContent = session.branch;
  }

  updateAllViews();
}

function updateCommitPathPreview() {
  const subject = dom.uploadSubject.value;
  const fileName = state.selectedUploadFile
    ? sanitizeFileName(state.selectedUploadFile.name)
    : '[ten-tep]';
  dom.commitPathPreview.textContent = subject
    ? `docs/${subject}/${fileName}`
    : `docs/[phan-vung]/${fileName}`;
}

function validateSelectedUploadFile() {
  updateCommitPathPreview();
  const session = getOwnerSession();
  const file = state.selectedUploadFile;
  const subject = dom.uploadSubject.value;

  dom.uploadAlert.hidden = true;
  dom.uploadAlert.classList.remove('is-error', 'is-warning');
  dom.overwriteConfirmWrap.hidden = true;
  dom.uploadSubmitBtn.disabled = !session || !subject;

  if (!file || !session || !subject) {
    if (session && !subject) {
      dom.uploadAlert.hidden = false;
      dom.uploadAlert.classList.add('is-warning');
      dom.uploadAlertMessage.textContent =
        'Bạn chưa có phân vùng nào. Hãy bấm "+ Tạo phân vùng mới" trước khi tải tài liệu lên.';
    }
    return { valid: false, duplicate: false };
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    dom.uploadAlert.hidden = false;
    dom.uploadAlert.classList.add('is-error');
    dom.uploadAlertMessage.textContent = `Cảnh báo dung lượng: Tệp "${file.name}" nặng ${formatBytes(file.size)}, vượt quá giới hạn 25 MB của GitHub API. Vui lòng chọn tệp nhỏ hơn 25 MB.`;
    dom.uploadSubmitBtn.disabled = true;
    return { valid: false, duplicate: false };
  }

  const safeName = sanitizeFileName(file.name);
  const expectedPath = `docs/${subject}/${safeName}`.toLowerCase();
  const duplicateDoc = state.documents.find((d) => d.filePath.toLowerCase() === expectedPath);

  if (duplicateDoc) {
    dom.uploadAlert.hidden = false;
    dom.uploadAlert.classList.add('is-warning');
    dom.uploadAlertMessage.textContent = `Cảnh báo trùng tên tệp: "${safeName}" đã tồn tại trong phân vùng docs/${subject}/ ("${duplicateDoc.title}"). Hãy đổi tên tệp hoặc tích xác nhận ghi đè.`;
    dom.overwriteConfirmWrap.hidden = false;
    dom.uploadSubmitBtn.disabled = !dom.confirmOverwriteCheckbox.checked;
    return { valid: dom.confirmOverwriteCheckbox.checked, duplicate: true };
  }

  return { valid: true, duplicate: false };
}

function handleFileSelection(file) {
  if (!file) return;
  state.selectedUploadFile = file;
  dom.confirmOverwriteCheckbox.checked = false;

  const safeName = sanitizeFileName(file.name);
  const ext = getFileExtension(safeName).toUpperCase();

  dom.dropZonePrompt.hidden = true;
  dom.selectedFileCard.hidden = false;
  dom.selectedFileExt.textContent = ext;
  dom.selectedFileName.textContent = safeName;
  dom.selectedFileSize.textContent = formatBytes(file.size);

  if (!dom.uploadTitle.value.trim()) {
    const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
    if (baseTitle) {
      dom.uploadTitle.value = baseTitle.charAt(0).toUpperCase() + baseTitle.slice(1);
    }
  }

  validateSelectedUploadFile();
}

function clearSelectedUploadFile() {
  state.selectedUploadFile = null;
  dom.uploadFileInput.value = '';
  dom.dropZonePrompt.hidden = false;
  dom.selectedFileCard.hidden = true;
  dom.confirmOverwriteCheckbox.checked = false;
  validateSelectedUploadFile();
}

/* ==========================================================================
   Modals Management
   ========================================================================== */
function openOwnerAuthModal() {
  dom.ghToken.value = '';
  dom.ownerAuthModal.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => dom.ghToken.focus(), 40);
}

function closeOwnerAuthModal() {
  dom.ownerAuthModal.hidden = true;
  restoreBodyScrollIfNoModal();
}

function openPartitionModal(selectForUpload = false) {
  if (!getOwnerSession()) return;
  state.selectPartitionOnCreate = selectForUpload;
  dom.partitionForm.reset();
  dom.partitionSlugPreview.textContent = 'docs/phan-vung-moi/';
  dom.partitionModal.hidden = false;
  document.body.style.overflow = 'hidden';
  setTimeout(() => dom.partitionNameInput.focus(), 40);
}

function closePartitionModal() {
  dom.partitionModal.hidden = true;
  restoreBodyScrollIfNoModal();
}

async function openPreviewModal(docId) {
  const doc = state.documents.find((d) => d.id === docId);
  if (!doc) return;
  state.currentPreviewDoc = doc;

  const subj = getSubjectById(doc.subject, getAllPartitions());
  const ext = (doc.format || getFileExtension(doc.fileName)).toUpperCase();

  dom.previewFormatBadge.textContent = ext;
  dom.previewSubjectBadge.textContent = subj.name;
  dom.previewModalTitle.textContent = doc.title;

  dom.previewZoomControls.hidden = true;
  dom.previewModalContainer.classList.remove('is-fullscreen');
  dom.previewFullscreenBtn.textContent = 'Toàn màn hình';
  state.currentImageZoom = 100;
  state.currentImageRotation = 0;
  dom.zoomLevelText.textContent = '100%';

  dom.previewModal.hidden = false;
  document.body.style.overflow = 'hidden';

  try {
    const { hasImageTools } = await renderDocumentPreview(doc, dom.previewModalBody);
    dom.previewZoomControls.hidden = !hasImageTools;
  } catch (err) {
    dom.previewModalBody.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'empty-state';
    box.style.margin = '24px';
    const h3 = document.createElement('h3');
    h3.textContent = 'Không thể mở bản xem trực tiếp';
    const p = document.createElement('p');
    p.textContent = err.message || 'Đã xảy ra lỗi khi đọc tệp tài liệu.';
    box.append(h3, p);
    dom.previewModalBody.appendChild(box);
  }
}

function closePreviewModal() {
  cleanupPreviewResources();
  state.currentPreviewDoc = null;
  dom.previewModal.hidden = true;
  dom.previewModalBody.innerHTML = '';
  dom.previewModalContainer.classList.remove('is-fullscreen');
  restoreBodyScrollIfNoModal();
}

function applyImageTransform() {
  dom.zoomLevelText.textContent = `${state.currentImageZoom}%`;
  const img = document.getElementById('preview-zoomable-img');
  if (img) {
    img.style.transform = `scale(${state.currentImageZoom / 100}) rotate(${state.currentImageRotation}deg)`;
  }
}

function applyImageZoom(nextZoom) {
  state.currentImageZoom = Math.min(250, Math.max(50, nextZoom));
  applyImageTransform();
}

function openEditModal(docId) {
  if (!getOwnerSession()) return;
  const doc = state.documents.find((d) => d.id === docId);
  if (!doc) return;
  populateSubjectDropdowns();
  dom.editDocId.value = doc.id;
  dom.editTitle.value = doc.title;
  dom.editSubject.value = doc.subject;
  dom.editType.value = doc.type;
  dom.editDescription.value = doc.description || '';
  dom.editModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeEditModal() {
  dom.editModal.hidden = true;
  restoreBodyScrollIfNoModal();
}

function openDeleteModal(docId) {
  if (!getOwnerSession()) return;
  const doc = state.documents.find((d) => d.id === docId);
  if (!doc) return;
  state.pendingDeleteId = doc.id;
  dom.deleteDocTitle.textContent = doc.title;
  dom.deleteDocPath.textContent = doc.filePath;
  dom.deleteModal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeDeleteModal() {
  state.pendingDeleteId = null;
  dom.deleteModal.hidden = true;
  restoreBodyScrollIfNoModal();
}

function restoreBodyScrollIfNoModal() {
  if (
    dom.previewModal.hidden &&
    dom.editModal.hidden &&
    dom.deleteModal.hidden &&
    dom.partitionModal.hidden &&
    dom.ownerAuthModal.hidden
  ) {
    document.body.style.overflow = '';
  }
}

/* ==========================================================================
   Event Listeners
   ========================================================================== */
function bindEvents() {
  dom.themeToggleBtn.addEventListener('click', toggleTheme);

  dom.mobileMenuBtn.addEventListener('click', () => {
    const isOpen = dom.mainNav.classList.toggle('open');
    dom.mobileMenuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  });

  dom.mainNav.addEventListener('click', (e) => {
    if (e.target.closest('.nav-link')) {
      dom.mainNav.classList.remove('open');
      dom.mobileMenuBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Search sync
  const syncSearch = (val) => {
    state.searchQuery = val;
    if (dom.heroSearchInput.value !== val) dom.heroSearchInput.value = val;
    if (dom.librarySearchInput.value !== val) dom.librarySearchInput.value = val;
    renderDocumentsLibrary();
  };

  dom.heroSearchInput.addEventListener('input', (e) => syncSearch(e.target.value));
  dom.librarySearchInput.addEventListener('input', (e) => syncSearch(e.target.value));

  dom.heroSearchClear.addEventListener('click', () => {
    syncSearch('');
    dom.heroSearchInput.focus();
  });

  dom.heroSearchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    syncSearch(dom.heroSearchInput.value);
    document.getElementById('library-section')?.scrollIntoView({ behavior: 'smooth' });
  });

  // Owner Auth Modal & Login/Logout
  dom.ownerLoginOpenBtn.addEventListener('click', openOwnerAuthModal);
  dom.emptyOwnerLoginBtn.addEventListener('click', openOwnerAuthModal);
  dom.ownerAuthCloseBtn.addEventListener('click', closeOwnerAuthModal);
  dom.ownerAuthCancelBtn.addEventListener('click', closeOwnerAuthModal);

  dom.adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    dom.adminConnectBtn.disabled = true;
    dom.adminConnectBtn.textContent = 'Đang xác thực quyền Chủ sở hữu...';

    try {
      const session = await connectOwnerGitHubSession({
        owner: dom.ghOwner.value,
        repo: dom.ghRepo.value,
        branch: dom.ghBranch.value,
        token: dom.ghToken.value
      });
      dom.ghToken.value = '';

      try {
        const remote = await fetchRemoteManifest(session);
        if (remote) {
          state.customPartitions = remote.partitions;
          state.documents = remote.documents;
        }
      } catch {
        // Repo chưa có dữ liệu mới
      }

      closeOwnerAuthModal();
      syncOwnerSessionUI();
      showToast('Đã xác thực quyền Chủ sở hữu! Bạn có thể tạo phân vùng và tải tài liệu lên.', 'success');
      document.getElementById('upload-section')?.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      showToast(err.message || 'Xác thực chủ sở hữu thất bại.', 'error');
    } finally {
      dom.adminConnectBtn.disabled = false;
      dom.adminConnectBtn.textContent = 'Xác thực Chủ sở hữu';
    }
  });

  const handleLogout = () => {
    closePreviewModal();
    clearInMemoryVaultData();
    logoutOwnerSession();
    syncOwnerSessionUI();
    showToast('Đã đăng xuất và khóa toàn bộ kho tài liệu riêng tư.', 'info');
  };
  dom.adminLogoutBtn.addEventListener('click', handleLogout);
  dom.headerLogoutBtn.addEventListener('click', handleLogout);
  dom.clearApiLogBtn.addEventListener('click', clearApiLogs);

  // Create Partition (Owner Only)
  dom.openPartitionModalBtn.addEventListener('click', () => openPartitionModal(false));
  dom.uploadAddPartitionBtn.addEventListener('click', () => openPartitionModal(true));

  dom.partitionNameInput.addEventListener('input', () => {
    const slug = slugifyVietnamese(dom.partitionNameInput.value);
    dom.partitionSlugPreview.textContent = `docs/${slug}/`;
  });

  dom.partitionForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!getOwnerSession()) return;

    const name = dom.partitionNameInput.value.trim();
    if (!name) {
      showToast('Vui lòng nhập tên phân vùng mới.', 'warning');
      return;
    }

    let slug = slugifyVietnamese(name);
    const existingIds = new Set(getAllPartitions().map((p) => p.id));
    if (existingIds.has(slug)) {
      slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    }

    const newPartition = {
      id: slug,
      name,
      description: dom.partitionDescInput.value.trim() || `Phân vùng học liệu: ${name}`,
      iconKey: dom.partitionIconSelect.value || 'folder',
      isCustom: true,
      createdAt: new Date().toISOString()
    };

    dom.partitionSaveBtn.disabled = true;
    dom.partitionSaveBtn.textContent = 'Đang tạo trên GitHub...';
    try {
      state.customPartitions = await createPartitionWithApi({
        partition: newPartition,
        currentPartitions: state.customPartitions,
        currentDocs: state.documents
      });
      closePartitionModal();
      populateSubjectDropdowns(newPartition.id);
      if (!state.selectPartitionOnCreate) {
        state.selectedSubject = newPartition.id;
      }
      dom.uploadSubject.value = newPartition.id;
      updateAllViews();
      showToast(`Đã tạo và lưu phân vùng "${name}" thành công!`, 'success');
    } catch (err) {
      showToast(err.message || 'Không thể tạo phân vùng mới.', 'error');
    } finally {
      dom.partitionSaveBtn.disabled = false;
      dom.partitionSaveBtn.textContent = 'Tạo phân vùng ngay';
    }
  });

  // Partition cards click & delete custom partition
  dom.subjectsGrid.addEventListener('click', async (e) => {
    if (e.target.closest('#grid-add-partition-tile')) {
      openPartitionModal(false);
      return;
    }

    const delBtn = e.target.closest('button[data-delete-partition]');
    if (delBtn) {
      e.stopPropagation();
      if (!getOwnerSession()) return;
      const partId = delBtn.dataset.deletePartition;
      const part = state.customPartitions.find((p) => p.id === partId);
      if (!part) return;
      const countInPart = state.documents.filter((d) => d.subject === partId).length;
      const msg =
        countInPart > 0
          ? `Phân vùng "${part.name}" đang có ${countInPart} tài liệu. Xóa phân vùng sẽ xóa luôn các tài liệu bên trong. Bạn chắc chắn chứ?`
          : `Bạn có chắc muốn xóa phân vùng "${part.name}"?`;
      if (!window.confirm(msg)) return;

      try {
        const { nextPartitions, nextDocs } = await deletePartitionWithApi({
          partitionId: partId,
          currentPartitions: state.customPartitions,
          currentDocs: state.documents
        });
        state.customPartitions = nextPartitions;
        state.documents = nextDocs;
        if (state.selectedSubject === partId) state.selectedSubject = 'all';
        updateAllViews();
        showToast(`Đã xóa phân vùng "${part.name}".`, 'info');
      } catch (err) {
        showToast(err.message || 'Lỗi khi xóa phân vùng.', 'error');
      }
      return;
    }

    const card = e.target.closest('.subject-card[data-subject-id]');
    if (!card) return;
    const subjectId = card.dataset.subjectId;
    state.selectedSubject = state.selectedSubject === subjectId ? 'all' : subjectId;
    if (state.selectedSubject !== 'all') {
      dom.uploadSubject.value = state.selectedSubject;
    }
    updateAllViews();
    if (state.selectedSubject !== 'all') {
      document.getElementById('library-section')?.scrollIntoView({ behavior: 'smooth' });
    }
  });

  dom.resetSubjectBtn.addEventListener('click', () => {
    state.selectedSubject = 'all';
    updateAllViews();
  });

  // Filters
  dom.filterSubject.addEventListener('change', (e) => {
    state.selectedSubject = e.target.value;
    if (state.selectedSubject !== 'all') dom.uploadSubject.value = state.selectedSubject;
    updateAllViews();
  });

  dom.filterType.addEventListener('change', (e) => {
    state.selectedType = e.target.value;
    renderDocumentsLibrary();
  });

  dom.typePills.addEventListener('click', (e) => {
    const pill = e.target.closest('.type-pill');
    if (!pill) return;
    state.selectedType = pill.dataset.type || 'all';
    renderDocumentsLibrary();
  });

  dom.partitionSubfolders.addEventListener('click', (e) => {
    const card = e.target.closest('.subfolder-card');
    if (!card) return;
    state.selectedType = card.dataset.subfolderType || 'all';
    renderDocumentsLibrary();
  });

  dom.sortOrder.addEventListener('change', (e) => {
    state.sortOrder = e.target.value;
    renderDocumentsLibrary();
  });

  const resetAllFilters = () => {
    state.selectedSubject = 'all';
    state.selectedType = 'all';
    syncSearch('');
    updateAllViews();
  };
  dom.clearFiltersBtn.addEventListener('click', resetAllFilters);
  dom.emptyResetBtn.addEventListener('click', resetAllFilters);

  // Document card actions
  dom.documentsGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, docId } = btn.dataset;
    const doc = state.documents.find((d) => d.id === docId);
    if (action === 'preview') openPreviewModal(docId);
    if (action === 'download' && doc) triggerDocumentDownload(doc);
    if (action === 'edit') openEditModal(docId);
    if (action === 'delete') openDeleteModal(docId);
  });

  dom.previewDownloadBtn.addEventListener('click', () => {
    if (state.currentPreviewDoc) triggerDocumentDownload(state.currentPreviewDoc);
  });

  // Drag & Drop Upload Zone (Owner Only)
  dom.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('#remove-file-btn')) return;
    dom.uploadFileInput.click();
  });

  dom.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      dom.uploadFileInput.click();
    }
  });

  dom.uploadFileInput.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelection(file);
  });

  dom.removeFileBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    clearSelectedUploadFile();
  });

  ['dragenter', 'dragover'].forEach((evtName) => {
    dom.dropZone.addEventListener(evtName, (e) => {
      e.preventDefault();
      dom.dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evtName) => {
    dom.dropZone.addEventListener(evtName, (e) => {
      e.preventDefault();
      dom.dropZone.classList.remove('drag-over');
    });
  });

  dom.dropZone.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileSelection(file);
  });

  dom.uploadSubject.addEventListener('change', validateSelectedUploadFile);
  dom.confirmOverwriteCheckbox.addEventListener('change', validateSelectedUploadFile);

  // Upload Submit (Owner Only)
  dom.uploadForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!getOwnerSession()) {
      showToast('Chỉ chủ sở hữu website mới được phép tải tài liệu lên.', 'error');
      return;
    }

    if (!state.selectedUploadFile) {
      showToast('Vui lòng kéo thả hoặc chọn một tệp tài liệu.', 'warning');
      return;
    }

    const title = dom.uploadTitle.value.trim();
    if (!title) {
      showToast('Vui lòng nhập tiêu đề tài liệu.', 'warning');
      dom.uploadTitle.focus();
      return;
    }

    const subject = dom.uploadSubject.value;
    if (!subject) {
      showToast('Vui lòng tạo ít nhất một phân vùng trước khi tải tài liệu lên.', 'warning');
      openPartitionModal(true);
      return;
    }
    const type = dom.uploadType.value;
    const description =
      dom.uploadDescription.value.trim() ||
      `Tài liệu ${DOC_TYPES[type] || ''} thuộc phân vùng ${getSubjectById(subject, getAllPartitions()).name}.`;

    const check = validateSelectedUploadFile();
    if (!check.valid) {
      showToast('Vui lòng kiểm tra cảnh báo tệp trước khi tải lên.', 'warning');
      return;
    }

    dom.uploadSubmitBtn.disabled = true;
    dom.uploadSubmitLabel.textContent = 'Đang tải tài liệu lên kho lưu trữ...';

    try {
      state.documents = await uploadDocumentWithApi({
        file: state.selectedUploadFile,
        title,
        subject,
        type,
        description,
        currentPartitions: state.customPartitions,
        currentDocs: state.documents,
        allowOverwrite: dom.confirmOverwriteCheckbox.checked
      });

      dom.uploadForm.reset();
      dom.uploadSubject.value = subject;
      clearSelectedUploadFile();
      state.selectedSubject = subject;
      updateAllViews();
      showToast(`Đã tải tài liệu "${title}" lên thành công!`, 'success');
    } catch (err) {
      if (err.code === 'DUPLICATE_FILE') {
        dom.uploadAlert.hidden = false;
        dom.uploadAlert.classList.add('is-warning');
        dom.uploadAlertMessage.textContent = err.message;
        dom.overwriteConfirmWrap.hidden = false;
      }
      showToast(err.message || 'Không thể tải tài liệu lên.', 'error');
    } finally {
      dom.uploadSubmitLabel.textContent = 'Tải tài liệu lên Website';
      validateSelectedUploadFile();
    }
  });

  // Edit Submit (Owner Only)
  dom.editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!getOwnerSession()) return;

    const docId = dom.editDocId.value;
    const title = dom.editTitle.value.trim();
    if (!title) {
      showToast('Tiêu đề tài liệu không được để trống.', 'warning');
      return;
    }

    dom.editSaveBtn.disabled = true;
    dom.editSaveBtn.textContent = 'Đang lưu...';
    try {
      state.documents = await updateDocumentWithApi({
        docId,
        title,
        subject: dom.editSubject.value,
        type: dom.editType.value,
        description: dom.editDescription.value.trim(),
        currentPartitions: state.customPartitions,
        currentDocs: state.documents
      });
      closeEditModal();
      updateAllViews();
      showToast('Đã cập nhật thông tin tài liệu!', 'success');
    } catch (err) {
      showToast(err.message || 'Lỗi khi cập nhật tài liệu.', 'error');
    } finally {
      dom.editSaveBtn.disabled = false;
      dom.editSaveBtn.textContent = 'Lưu thay đổi';
    }
  });

  // Delete Confirm (Owner Only)
  dom.deleteConfirmBtn.addEventListener('click', async () => {
    if (!state.pendingDeleteId || !getOwnerSession()) return;
    dom.deleteConfirmBtn.disabled = true;
    dom.deleteConfirmBtn.textContent = 'Đang xóa...';
    try {
      state.documents = await deleteDocumentWithApi({
        docId: state.pendingDeleteId,
        currentPartitions: state.customPartitions,
        currentDocs: state.documents
      });
      closeDeleteModal();
      updateAllViews();
      showToast('Đã xóa tài liệu khỏi kho lưu trữ.', 'info');
    } catch (err) {
      showToast(err.message || 'Lỗi khi xóa tài liệu.', 'error');
    } finally {
      dom.deleteConfirmBtn.disabled = false;
      dom.deleteConfirmBtn.textContent = 'Xác nhận xóa';
    }
  });

  // Modal Close Controls
  dom.previewCloseBtn.addEventListener('click', closePreviewModal);
  dom.editCloseBtn.addEventListener('click', closeEditModal);
  dom.editCancelBtn.addEventListener('click', closeEditModal);
  dom.deleteCloseBtn.addEventListener('click', closeDeleteModal);
  dom.deleteCancelBtn.addEventListener('click', closeDeleteModal);
  dom.partitionCloseBtn.addEventListener('click', closePartitionModal);
  dom.partitionCancelBtn.addEventListener('click', closePartitionModal);

  dom.previewFullscreenBtn.addEventListener('click', () => {
    const isFull = dom.previewModalContainer.classList.toggle('is-fullscreen');
    dom.previewFullscreenBtn.textContent = isFull ? 'Thu gọn' : 'Toàn màn hình';
  });

  [
    dom.previewModal,
    dom.editModal,
    dom.deleteModal,
    dom.partitionModal,
    dom.ownerAuthModal
  ].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        if (backdrop === dom.previewModal) closePreviewModal();
        if (backdrop === dom.editModal) closeEditModal();
        if (backdrop === dom.deleteModal) closeDeleteModal();
        if (backdrop === dom.partitionModal) closePartitionModal();
        if (backdrop === dom.ownerAuthModal) closeOwnerAuthModal();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!dom.previewModal.hidden) closePreviewModal();
      if (!dom.editModal.hidden) closeEditModal();
      if (!dom.deleteModal.hidden) closeDeleteModal();
      if (!dom.partitionModal.hidden) closePartitionModal();
      if (!dom.ownerAuthModal.hidden) closeOwnerAuthModal();
    }
  });

  dom.zoomInBtn.addEventListener('click', () => applyImageZoom(state.currentImageZoom + 25));
  dom.zoomOutBtn.addEventListener('click', () => applyImageZoom(state.currentImageZoom - 25));
  dom.zoomResetBtn.addEventListener('click', () => {
    state.currentImageRotation = 0;
    applyImageZoom(100);
  });
  dom.rotateImgBtn.addEventListener('click', () => {
    state.currentImageRotation = (state.currentImageRotation + 90) % 360;
    applyImageTransform();
  });

  onApiLogChange((logs) => {
    if (!logs.length) {
      dom.apiLogList.innerHTML = '<li class="api-log-empty">Sẵn sàng nhận thao tác tải lên từ chủ sở hữu.</li>';
      return;
    }
    dom.apiLogList.innerHTML = logs.map((item) => `<li>${escapeHTML(item)}</li>`).join('');
  });
}

/* ==========================================================================
   Bootstrap Application
   ========================================================================== */
async function loadInitialData() {
  const existingSession = getOwnerSession();

  // Kho lưu trữ ở chế độ Private: chỉ tải danh mục tài liệu khi Chủ sở hữu đã đăng nhập
  if (existingSession) {
    try {
      const remote = await fetchRemoteManifest(existingSession);
      if (remote) {
        state.customPartitions = remote.partitions;
        state.documents = remote.documents;
        return;
      }
    } catch {
      // ignore
    }
  }

  state.customPartitions = [];
  state.documents = [];
}

async function init() {
  syncThemeLabel();
  bindEvents();
  await loadInitialData();
  populateSubjectDropdowns();
  syncOwnerSessionUI();
}

init();
