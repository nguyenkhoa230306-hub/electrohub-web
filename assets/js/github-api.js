/**
 * ElectroHub - Strict Website Owner GitHub Contents API Service
 * Bảo mật:
 * - Chỉ duy nhất chủ sở hữu website (nguyenkhoa230306-hub) có token quyền ghi (Contents: Read & Write)
 *   trên repository đích mới có thể đăng nhập, tạo/xóa phân vùng, tải tài liệu lên, sửa hoặc xóa.
 * - Không lưu bất kỳ token nào trong mã nguồn; chỉ lưu trong sessionStorage của phiên hiện tại.
 * - Hỗ trợ đọc tệp trực tiếp từ cả repository Private thông qua GitHub API raw media type.
 */

import {
  MAX_FILE_SIZE_BYTES,
  arrayBufferToBase64,
  base64ToUtf8,
  getFileExtension,
  getMimeTypeForExt,
  sanitizeFileName,
  utf8ToBase64
} from './utils.js';

export const WEBSITE_OWNER = 'nguyenkhoa230306-hub';
export const DEFAULT_REPO = 'electrohub-docs';
export const DEFAULT_BRANCH = 'main';

const SESSION_STORAGE_KEY = 'electrohub_owner_session_v2';
const GITHUB_API_BASE = 'https://api.github.com';

const apiLogs = [];
let logSubscriber = null;

function pushApiLog(method, endpoint, note = '') {
  const time = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  const entry = `[${time}] ${method} ${endpoint}${note ? ` — ${note}` : ''}`;
  apiLogs.unshift(entry);
  if (apiLogs.length > 30) apiLogs.pop();
  if (typeof logSubscriber === 'function') {
    logSubscriber([...apiLogs]);
  }
}

export function onApiLogChange(callback) {
  logSubscriber = callback;
  callback([...apiLogs]);
}

export function clearApiLogs() {
  apiLogs.length = 0;
  if (typeof logSubscriber === 'function') {
    logSubscriber([]);
  }
}

export function getOwnerSession() {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !parsed.token ||
      String(parsed.owner || '').toLowerCase() !== WEBSITE_OWNER.toLowerCase()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function logoutOwnerSession() {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
  pushApiLog('AUTH', 'Đăng xuất phiên chủ sở hữu', 'Đã xóa token khỏi sessionStorage');
}

function validateRepoIdentifier(str) {
  return /^[A-Za-z0-9_.-]{1,100}$/.test(String(str ?? '').trim());
}

function encodeRepoPath(repoPath) {
  return String(repoPath)
    .replace(/^\/+/, '')
    .split('/')
    .map(encodeURIComponent)
    .join('/');
}

function buildGitHubHeaders(token, accept = 'application/vnd.github+json') {
  return {
    Authorization: `Bearer ${token}`,
    Accept: accept,
    'X-GitHub-Api-Version': '2022-11-28'
  };
}

/**
 * Xác thực quyền Chủ sở hữu website (bắt buộc đúng tài khoản WEBSITE_OWNER và có quyền push/write)
 */
export async function connectOwnerGitHubSession({
  owner = WEBSITE_OWNER,
  repo = DEFAULT_REPO,
  branch = DEFAULT_BRANCH,
  token
}) {
  const cleanOwner = String(owner ?? '').trim();
  const cleanRepo = String(repo ?? '').trim();
  const cleanBranch = String(branch ?? DEFAULT_BRANCH).trim() || DEFAULT_BRANCH;
  const cleanToken = String(token ?? '').trim();

  if (cleanOwner.toLowerCase() !== WEBSITE_OWNER.toLowerCase()) {
    throw new Error(`Chỉ chủ sở hữu website (${WEBSITE_OWNER}) mới được phép đăng nhập quản trị.`);
  }
  if (!validateRepoIdentifier(cleanRepo)) {
    throw new Error('Tên Repository không hợp lệ.');
  }
  if (!cleanToken) {
    throw new Error('Vui lòng nhập GitHub Fine-grained Personal Access Token của chủ sở hữu.');
  }

  const endpoint = `/repos/${encodeURIComponent(cleanOwner)}/${encodeURIComponent(cleanRepo)}`;
  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: 'GET',
    headers: buildGitHubHeaders(cleanToken),
    cache: 'no-store'
  });

  if (res.status === 401) {
    throw new Error('Token không hợp lệ hoặc đã hết hạn (HTTP 401).');
  }
  if (res.status === 403 || res.status === 404) {
    throw new Error(
      'Không truy cập được kho lưu trữ. Hãy kiểm tra Fine-grained Token đã được cấp quyền Contents (Read and write) cho đúng repository này chưa.'
    );
  }
  if (!res.ok) {
    throw new Error(`Lỗi kết nối GitHub API (HTTP ${res.status}).`);
  }

  const repoInfo = await res.json();
  if (String(repoInfo?.owner?.login || '').toLowerCase() !== WEBSITE_OWNER.toLowerCase()) {
    throw new Error('Repository không thuộc quyền sở hữu của chủ website.');
  }

  // Kiểm tra quyền ghi (push/admin) nếu GitHub trả về trường permissions
  if (repoInfo.permissions && repoInfo.permissions.push === false && repoInfo.permissions.admin === false) {
    throw new Error('Token này chỉ có quyền đọc, không có quyền ghi của chủ sở hữu website.');
  }

  const session = {
    owner: WEBSITE_OWNER,
    repo: cleanRepo,
    branch: cleanBranch,
    isPrivateRepo: Boolean(repoInfo.private),
    token: cleanToken
  };

  window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  pushApiLog('AUTH', endpoint, `Đã xác thực chủ sở hữu ${WEBSITE_OWNER}`);
  return session;
}

async function getGitHubFileInfo(session, filePath) {
  const encodedPath = encodeRepoPath(filePath);
  const endpoint = `/repos/${session.owner}/${session.repo}/contents/${encodedPath}?ref=${encodeURIComponent(session.branch)}`;
  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: 'GET',
    headers: buildGitHubHeaders(session.token),
    cache: 'no-store'
  });

  if (res.status === 404) return null;
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Không đọc được ${filePath} trên GitHub (HTTP ${res.status}).`);
  }
  return await res.json();
}

/**
 * Tải nội dung nhị phân thô của tệp từ repository (hỗ trợ cả repository Private!)
 */
export async function fetchRepoFileArrayBuffer(session, filePath) {
  const encodedPath = encodeRepoPath(filePath);
  const endpoint = `/repos/${session.owner}/${session.repo}/contents/${encodedPath}?ref=${encodeURIComponent(session.branch)}`;
  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: 'GET',
    headers: buildGitHubHeaders(session.token, 'application/vnd.github.raw+json'),
    cache: 'no-store'
  });
  if (!res.ok) {
    throw new Error(`Không tải được tệp từ GitHub (HTTP ${res.status}).`);
  }
  return await res.arrayBuffer();
}

async function putGitHubFile(session, filePath, base64Content, commitMessage, sha = undefined) {
  const encodedPath = encodeRepoPath(filePath);
  const endpoint = `/repos/${session.owner}/${session.repo}/contents/${encodedPath}`;
  const payload = {
    message: commitMessage,
    content: base64Content,
    branch: session.branch
  };
  if (sha) payload.sha = sha;

  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: 'PUT',
    headers: {
      ...buildGitHubHeaders(session.token),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Commit thất bại cho ${filePath} (HTTP ${res.status}).`);
  }
  pushApiLog('PUT', endpoint, commitMessage);
  return await res.json();
}

async function deleteGitHubFile(session, filePath, sha, commitMessage) {
  const encodedPath = encodeRepoPath(filePath);
  const endpoint = `/repos/${session.owner}/${session.repo}/contents/${encodedPath}`;
  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: 'DELETE',
    headers: {
      ...buildGitHubHeaders(session.token),
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      message: commitMessage,
      sha,
      branch: session.branch
    })
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || `Xóa tệp ${filePath} thất bại (HTTP ${res.status}).`);
  }
  pushApiLog('DELETE', endpoint, commitMessage);
  return await res.json();
}

export function normalizeManifestData(parsed) {
  if (Array.isArray(parsed)) {
    return { partitions: [], documents: parsed };
  }
  return {
    partitions: Array.isArray(parsed?.partitions) ? parsed.partitions : [],
    documents: Array.isArray(parsed?.documents) ? parsed.documents : []
  };
}

function serializeCleanManifest(partitions, documents) {
  const cleanPartitions = (partitions || []).map(({ id, name, description, iconKey, createdAt }) => ({
    id,
    name,
    description,
    iconKey: iconKey || 'folder',
    isCustom: true,
    createdAt: createdAt || new Date().toISOString()
  }));

  const cleanDocuments = (documents || []).map(
    ({ blobUrl, inlineText, fileBuffer, previewPath, remoteDownloadUrl, ...rest }) => rest
  );

  return JSON.stringify(
    {
      partitions: cleanPartitions,
      documents: cleanDocuments
    },
    null,
    2
  );
}

export async function fetchRemoteManifest(session) {
  if (!session) return null;
  const info = await getGitHubFileInfo(session, 'data/documents.json');
  if (!info || !info.content) {
    return { partitions: [], documents: [], sha: info?.sha };
  }
  const parsed = JSON.parse(base64ToUtf8(info.content));
  const norm = normalizeManifestData(parsed);
  return { ...norm, sha: info.sha };
}

/**
 * Chủ website tạo phân vùng lưu trữ mới trên GitHub
 */
export async function createPartitionWithApi({ partition, currentPartitions, currentDocs }) {
  const session = getOwnerSession();
  if (!session) {
    throw new Error('Chỉ chủ sở hữu website mới được phép tạo phân vùng.');
  }

  // Tạo thư mục docs/[phân-vùng]/.gitkeep trên nhánh chính
  const keepPath = `docs/${partition.id}/.gitkeep`;
  const existingKeep = await getGitHubFileInfo(session, keepPath);
  if (!existingKeep) {
    await putGitHubFile(
      session,
      keepPath,
      '',
      `docs(${partition.id}): khởi tạo phân vùng "${partition.name}"`
    );
  }

  const remote = await fetchRemoteManifest(session);
  const basePartitions = remote?.partitions ?? currentPartitions;
  const baseDocs = remote?.documents ?? currentDocs;

  const nextPartitions = [...basePartitions.filter((p) => p.id !== partition.id), partition];
  const jsonStr = serializeCleanManifest(nextPartitions, baseDocs);

  await putGitHubFile(
    session,
    'data/documents.json',
    utf8ToBase64(jsonStr),
    `data: thêm phân vùng "${partition.name}"`,
    remote?.sha
  );

  return nextPartitions;
}

/**
 * Chủ website xóa phân vùng tự tạo trên GitHub
 */
export async function deletePartitionWithApi({ partitionId, currentPartitions, currentDocs }) {
  const session = getOwnerSession();
  if (!session) {
    throw new Error('Chỉ chủ sở hữu website mới được phép xóa phân vùng.');
  }

  const remote = await fetchRemoteManifest(session);
  const basePartitions = remote?.partitions ?? currentPartitions;
  const baseDocs = remote?.documents ?? currentDocs;

  const docsInPartition = baseDocs.filter((d) => d.subject === partitionId);
  for (const doc of docsInPartition) {
    const fInfo = await getGitHubFileInfo(session, doc.filePath);
    if (fInfo?.sha) {
      await deleteGitHubFile(
        session,
        doc.filePath,
        fInfo.sha,
        `docs(${partitionId}): xóa tệp ${doc.fileName}`
      );
    }
  }

  const keepPath = `docs/${partitionId}/.gitkeep`;
  const keepInfo = await getGitHubFileInfo(session, keepPath);
  if (keepInfo?.sha) {
    await deleteGitHubFile(session, keepPath, keepInfo.sha, `docs(${partitionId}): xóa phân vùng`);
  }

  const nextPartitions = basePartitions.filter((p) => p.id !== partitionId);
  const nextDocs = baseDocs.filter((d) => d.subject !== partitionId);

  // Đọc lại sha mới nhất của data/documents.json
  const latestJson = await getGitHubFileInfo(session, 'data/documents.json');
  await putGitHubFile(
    session,
    'data/documents.json',
    utf8ToBase64(serializeCleanManifest(nextPartitions, nextDocs)),
    `data: xóa phân vùng ${partitionId}`,
    latestJson?.sha
  );

  return { nextPartitions, nextDocs };
}

/**
 * Chủ website tải tài liệu mới lên docs/[phân-vùng]/ và cập nhật data/documents.json
 */
export async function uploadDocumentWithApi({
  file,
  title,
  subject,
  type,
  description,
  currentPartitions,
  currentDocs,
  allowOverwrite = false
}) {
  const session = getOwnerSession();
  if (!session) {
    throw new Error('Chỉ chủ sở hữu website đã đăng nhập mới được phép tải tài liệu lên.');
  }
  if (!file) {
    throw new Error('Vui lòng chọn tệp tài liệu cần tải lên.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('Tệp vượt quá giới hạn 25 MB của GitHub Contents API. Vui lòng nén hoặc chia nhỏ tệp.');
  }

  const safeFileName = sanitizeFileName(file.name);
  const targetPath = `docs/${subject}/${safeFileName}`;
  const ext = getFileExtension(safeFileName);
  const todayIso = new Date().toISOString().slice(0, 10);

  const existingRemoteFile = await getGitHubFileInfo(session, targetPath);
  if (existingRemoteFile && !allowOverwrite) {
    const err = new Error(`Tệp "${safeFileName}" đã tồn tại trên GitHub tại ${targetPath}.`);
    err.code = 'DUPLICATE_FILE';
    throw err;
  }

  const buffer = await file.arrayBuffer();
  const fileBase64 = arrayBufferToBase64(buffer);

  await putGitHubFile(
    session,
    targetPath,
    fileBase64,
    `docs(${subject}): tải lên ${safeFileName}`,
    existingRemoteFile?.sha
  );

  const remote = await fetchRemoteManifest(session);
  const basePartitions = remote?.partitions ?? currentPartitions;
  const baseDocs = remote?.documents ?? currentDocs;

  const newDocRecord = {
    id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: String(title).trim(),
    subject,
    type,
    description: String(description).trim(),
    fileName: safeFileName,
    filePath: targetPath,
    format: ext,
    sizeBytes: file.size,
    uploadedAt: todayIso
  };

  const existingIdx = baseDocs.findIndex((d) => d.filePath.toLowerCase() === targetPath.toLowerCase());
  let updatedJsonDocs;
  if (existingIdx >= 0) {
    newDocRecord.id = baseDocs[existingIdx].id;
    updatedJsonDocs = baseDocs.map((d, idx) => (idx === existingIdx ? newDocRecord : d));
  } else {
    updatedJsonDocs = [newDocRecord, ...baseDocs];
  }

  await putGitHubFile(
    session,
    'data/documents.json',
    utf8ToBase64(serializeCleanManifest(basePartitions, updatedJsonDocs)),
    `data: thêm/cập nhật tài liệu "${newDocRecord.title}"`,
    remote?.sha
  );

  const typedBlob = new Blob([buffer], { type: getMimeTypeForExt(ext) });
  const immediateViewRecord = {
    ...newDocRecord,
    blobUrl: URL.createObjectURL(typedBlob),
    fileBuffer: buffer
  };

  return updatedJsonDocs.map((d) => (d.id === newDocRecord.id ? immediateViewRecord : d));
}

/**
 * Chủ website chỉnh sửa thông tin tài liệu
 */
export async function updateDocumentWithApi({
  docId,
  title,
  subject,
  type,
  description,
  currentPartitions,
  currentDocs
}) {
  const session = getOwnerSession();
  if (!session) {
    throw new Error('Chỉ chủ sở hữu website mới được phép chỉnh sửa tài liệu.');
  }

  const targetDoc = currentDocs.find((d) => d.id === docId);
  if (!targetDoc) {
    throw new Error('Không tìm thấy tài liệu cần chỉnh sửa.');
  }

  let nextFilePath = targetDoc.filePath;
  if (subject !== targetDoc.subject) {
    const candidatePath = `docs/${subject}/${targetDoc.fileName}`;
    const oldInfo = await getGitHubFileInfo(session, targetDoc.filePath);
    if (oldInfo?.content) {
      const destInfo = await getGitHubFileInfo(session, candidatePath);
      await putGitHubFile(
        session,
        candidatePath,
        oldInfo.content.replace(/\s+/g, ''),
        `docs(${subject}): chuyển ${targetDoc.fileName} sang phân vùng mới`,
        destInfo?.sha
      );
      await deleteGitHubFile(
        session,
        targetDoc.filePath,
        oldInfo.sha,
        `docs(${targetDoc.subject}): dọn tệp cũ sau khi chuyển phân vùng`
      );
      nextFilePath = candidatePath;
    }
  }

  const remote = await fetchRemoteManifest(session);
  const basePartitions = remote?.partitions ?? currentPartitions;

  const updatedItem = {
    ...targetDoc,
    title: String(title).trim(),
    subject,
    type,
    description: String(description).trim(),
    filePath: nextFilePath
  };

  const nextDocs = currentDocs.map((d) => (d.id === docId ? updatedItem : d));

  await putGitHubFile(
    session,
    'data/documents.json',
    utf8ToBase64(serializeCleanManifest(basePartitions, nextDocs)),
    `data: chỉnh sửa thông tin "${updatedItem.title}"`,
    remote?.sha
  );

  return nextDocs;
}

/**
 * Chủ website xóa tài liệu
 */
export async function deleteDocumentWithApi({ docId, currentPartitions, currentDocs }) {
  const session = getOwnerSession();
  if (!session) {
    throw new Error('Chỉ chủ sở hữu website mới được phép xóa tài liệu.');
  }

  const targetDoc = currentDocs.find((d) => d.id === docId);
  if (!targetDoc) {
    throw new Error('Không tìm thấy tài liệu cần xóa.');
  }

  const remoteFileInfo = await getGitHubFileInfo(session, targetDoc.filePath);
  if (remoteFileInfo?.sha) {
    await deleteGitHubFile(
      session,
      targetDoc.filePath,
      remoteFileInfo.sha,
      `docs(${targetDoc.subject}): xóa ${targetDoc.fileName}`
    );
  }

  const remote = await fetchRemoteManifest(session);
  const basePartitions = remote?.partitions ?? currentPartitions;
  const nextDocs = currentDocs.filter((d) => d.id !== docId);

  await putGitHubFile(
    session,
    'data/documents.json',
    utf8ToBase64(serializeCleanManifest(basePartitions, nextDocs)),
    `data: xóa tài liệu "${targetDoc.title}"`,
    remote?.sha
  );

  if (targetDoc.blobUrl) {
    URL.revokeObjectURL(targetDoc.blobUrl);
  }
  return nextDocs;
}
