/**
 * ElectroHub - Direct In-Web Office & Study Document Reader
 * Tập trung đọc trực tiếp các tệp tài liệu thông dụng trên trình duyệt mà không cần tải về máy:
 * - PDF (.pdf)
 * - Word (.docx): Tiêu đề, đoạn văn, in đậm/nghiêng/gạch chân, danh sách, bảng biểu & ảnh nhúng
 * - Excel & Bảng dữ liệu (.xlsx, .csv, .tsv): Hỗ trợ nhiều trang tính (sheets)
 * - PowerPoint (.pptx): Đọc từng trang chiếu (slide) kèm hình ảnh minh họa
 * - Hình ảnh (.png, .jpg, .jpeg, .webp, .gif, .svg, .bmp): Phóng to, thu nhỏ, xoay ảnh 90°
 * - Văn bản & Ghi chú (.txt, .md): Hiển thị dạng trang giấy sạch sẽ, dễ đọc
 * Toàn bộ nội dung văn bản đều được escape chống XSS nghiêm ngặt.
 */

import { escapeHTML, getFileExtension, getMimeTypeForExt, resolveSafeDocUrl } from './utils.js';
import { fetchRepoFileArrayBuffer, getOwnerSession } from './github-api.js';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp']);
let activeTempObjectUrls = [];

export function cleanupPreviewResources() {
  for (const url of activeTempObjectUrls) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
  activeTempObjectUrls = [];
}

function createTrackedBlobUrl(bytes, ext) {
  const blob = new Blob([bytes], { type: getMimeTypeForExt(ext) });
  const url = URL.createObjectURL(blob);
  activeTempObjectUrls.push(url);
  return url;
}

/* ==========================================================================
   ZIP / OpenXML Reader (Hỗ trợ chuẩn Central Directory cho .docx, .xlsx, .pptx)
   ========================================================================== */
async function inflateRawBytes(compData) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt hiện tại không hỗ trợ giải nén tệp Office trực tiếp.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compData);
  writer.close();
  const buf = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(buf);
}

async function extractZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map();

  // Tìm End of Central Directory (0x06054b50) từ cuối tệp ngược lên
  let eocdOffset = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset !== -1) {
    const totalEntries = view.getUint16(eocdOffset + 10, true);
    let cdPos = view.getUint32(eocdOffset + 16, true);

    for (let idx = 0; idx < totalEntries && cdPos + 46 <= bytes.length; idx++) {
      if (view.getUint32(cdPos, true) !== 0x02014b50) break;
      const method = view.getUint16(cdPos + 10, true);
      const compSize = view.getUint32(cdPos + 20, true);
      const nameLen = view.getUint16(cdPos + 28, true);
      const extraLen = view.getUint16(cdPos + 30, true);
      const commentLen = view.getUint16(cdPos + 32, true);
      const localOffset = view.getUint32(cdPos + 42, true);

      const entryName = decoder.decode(bytes.subarray(cdPos + 46, cdPos + 46 + nameLen));
      cdPos += 46 + nameLen + extraLen + commentLen;

      if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
        continue;
      }
      const localNameLen = view.getUint16(localOffset + 26, true);
      const localExtraLen = view.getUint16(localOffset + 28, true);
      const dataStart = localOffset + 30 + localNameLen + localExtraLen;
      const compSlice = bytes.subarray(dataStart, dataStart + compSize);

      entries.set(entryName, { method, compSlice });
    }
  } else {
    // Fallback đọc tuần tự Local File Header nếu không tìm thấy EOCD
    let offset = 0;
    while (offset + 30 < bytes.length && view.getUint32(offset, true) === 0x04034b50) {
      const method = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const entryName = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
      const dataStart = offset + 30 + nameLen + extraLen;
      entries.set(entryName, { method, compSlice: bytes.subarray(dataStart, dataStart + compSize) });
      offset = dataStart + compSize;
    }
  }

  async function readBytes(name) {
    const item = entries.get(name);
    if (!item) return null;
    if (item.method === 0) return item.compSlice;
    if (item.method === 8) return await inflateRawBytes(item.compSlice);
    return null;
  }

  async function readText(name) {
    const raw = await readBytes(name);
    return raw ? decoder.decode(raw) : null;
  }

  return { entries, readBytes, readText };
}

/* ==========================================================================
   Word (.docx) Reader
   ========================================================================== */
function localNameOf(node) {
  return node.localName || node.nodeName.split(':').pop();
}

async function renderDocxToHtml(arrayBuffer) {
  const zip = await extractZipEntries(arrayBuffer);
  const docXmlText = await zip.readText('word/document.xml');
  if (!docXmlText) {
    throw new Error('Không tìm thấy nội dung văn bản trong tệp Word (.docx) này.');
  }

  // Đọc bảng ánh xạ hình ảnh word/_rels/document.xml.rels (nếu tệp Word có chèn ảnh)
  const relMap = new Map();
  const relsXmlText = await zip.readText('word/_rels/document.xml.rels');
  if (relsXmlText) {
    const relsDoc = new DOMParser().parseFromString(relsXmlText, 'application/xml');
    for (const rel of Array.from(relsDoc.getElementsByTagNameNS('*', 'Relationship'))) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target') || '';
      if (id && target) {
        const cleanTarget = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\.\//, '')}`;
        relMap.set(id, cleanTarget);
      }
    }
  }

  const mediaUrlCache = new Map();
  async function getEmbeddedImageUrl(rId) {
    if (!rId || !relMap.has(rId)) return null;
    if (mediaUrlCache.has(rId)) return mediaUrlCache.get(rId);
    const mediaPath = relMap.get(rId);
    const imgBytes = await zip.readBytes(mediaPath);
    if (!imgBytes) return null;
    const ext = getFileExtension(mediaPath);
    if (!IMAGE_EXTS.has(ext)) return null;
    const url = createTrackedBlobUrl(imgBytes, ext);
    mediaUrlCache.set(rId, url);
    return url;
  }

  async function renderParagraphNode(pNode) {
    let styleVal = '';
    let isListItem = false;

    for (const child of Array.from(pNode.children)) {
      if (localNameOf(child) === 'pPr') {
        for (const pr of Array.from(child.children)) {
          const ln = localNameOf(pr);
          if (ln === 'pStyle') {
            styleVal = (pr.getAttribute('w:val') || pr.getAttribute('val') || '').toLowerCase();
          }
          if (ln === 'numPr') {
            isListItem = true;
          }
        }
      }
    }

    const parts = [];
    const blips = Array.from(pNode.getElementsByTagNameNS('*', 'blip'));
    for (const blip of blips) {
      const rId = blip.getAttribute('r:embed') || blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed');
      const imgUrl = await getEmbeddedImageUrl(rId);
      if (imgUrl) {
        parts.push(`<div class="doc-inline-image"><img src="${escapeHTML(imgUrl)}" alt="Hình minh họa trong tài liệu Word" /></div>`);
      }
    }

    const runs = Array.from(pNode.children).filter((n) => {
      const ln = localNameOf(n);
      return ln === 'r' || ln === 'hyperlink';
    });

    const extractRunHtml = (rNode) => {
      let bold = false;
      let italic = false;
      let underline = false;
      let chunk = '';

      for (const c of Array.from(rNode.children)) {
        const ln = localNameOf(c);
        if (ln === 'rPr') {
          for (const st of Array.from(c.children)) {
            const stName = localNameOf(st);
            const val = st.getAttribute('w:val') || st.getAttribute('val');
            if (stName === 'b' && val !== '0' && val !== 'false') bold = true;
            if (stName === 'i' && val !== '0' && val !== 'false') italic = true;
            if (stName === 'u' && val !== 'none') underline = true;
          }
        } else if (ln === 't') {
          chunk += escapeHTML(c.textContent || '');
        } else if (ln === 'tab') {
          chunk += '&emsp;';
        } else if (ln === 'br' || ln === 'cr') {
          chunk += '<br />';
        }
      }

      if (!chunk) return '';
      if (bold) chunk = `<strong>${chunk}</strong>`;
      if (italic) chunk = `<em>${chunk}</em>`;
      if (underline) chunk = `<u>${chunk}</u>`;
      return chunk;
    };

    for (const node of runs) {
      if (localNameOf(node) === 'hyperlink') {
        const inner = Array.from(node.children)
          .filter((c) => localNameOf(c) === 'r')
          .map(extractRunHtml)
          .join('');
        parts.push(inner);
      } else {
        parts.push(extractRunHtml(node));
      }
    }

    const combined = parts.join('').trim();
    if (!combined) return null;

    if (isListItem) {
      return { type: 'li', html: `<li>${combined}</li>` };
    }
    if (styleVal.includes('title') && !styleVal.includes('subtitle')) {
      return { type: 'block', html: `<h1>${combined}</h1>` };
    }
    if (styleVal.includes('heading1') || styleVal === '1') {
      return { type: 'block', html: `<h2>${combined}</h2>` };
    }
    if (styleVal.includes('heading2') || styleVal === '2') {
      return { type: 'block', html: `<h3>${combined}</h3>` };
    }
    if (styleVal.includes('heading3') || styleVal === '3') {
      return { type: 'block', html: `<h4>${combined}</h4>` };
    }
    return { type: 'block', html: `<p>${combined}</p>` };
  }

  async function renderTableNode(tblNode) {
    const trNodes = Array.from(tblNode.children).filter((n) => localNameOf(n) === 'tr');
    if (!trNodes.length) return '';

    const rowsHtml = [];
    for (let rIdx = 0; rIdx < trNodes.length; rIdx++) {
      const tcNodes = Array.from(trNodes[rIdx].children).filter((n) => localNameOf(n) === 'tc');
      const cellsHtml = [];
      for (const tc of tcNodes) {
        let colspan = 1;
        const tcPr = Array.from(tc.children).find((n) => localNameOf(n) === 'tcPr');
        if (tcPr) {
          const gs = Array.from(tcPr.children).find((n) => localNameOf(n) === 'gridSpan');
          if (gs) {
            colspan = Math.max(1, parseInt(gs.getAttribute('w:val') || gs.getAttribute('val') || '1', 10) || 1);
          }
        }
        const pList = Array.from(tc.children).filter((n) => localNameOf(n) === 'p');
        const cellInner = [];
        for (const p of pList) {
          const rendered = await renderParagraphNode(p);
          if (rendered) {
            cellInner.push(rendered.html.replace(/^<p>|<\/p>$/g, ''));
          }
        }
        const tag = rIdx === 0 ? 'th' : 'td';
        const spanAttr = colspan > 1 ? ` colspan="${colspan}"` : '';
        cellsHtml.push(`<${tag}${spanAttr}>${cellInner.join('<br />') || '&nbsp;'}</${tag}>`);
      }
      rowsHtml.push(`<tr>${cellsHtml.join('')}</tr>`);
    }

    return `<div class="table-scroll-wrap"><table>${rowsHtml.join('')}</table></div>`;
  }

  const xmlDoc = new DOMParser().parseFromString(docXmlText, 'application/xml');
  const bodyNode = xmlDoc.getElementsByTagNameNS('*', 'body')[0];
  if (!bodyNode) {
    throw new Error('Cấu trúc tệp Word không hợp lệ.');
  }

  const outHtml = [];
  let inList = false;
  const flushList = () => {
    if (inList) {
      outHtml.push('</ul>');
      inList = false;
    }
  };

  for (const child of Array.from(bodyNode.children)) {
    const ln = localNameOf(child);
    if (ln === 'p') {
      const res = await renderParagraphNode(child);
      if (!res) continue;
      if (res.type === 'li') {
        if (!inList) {
          outHtml.push('<ul>');
          inList = true;
        }
        outHtml.push(res.html);
      } else {
        flushList();
        outHtml.push(res.html);
      }
    } else if (ln === 'tbl') {
      flushList();
      const tblHtml = await renderTableNode(child);
      if (tblHtml) outHtml.push(tblHtml);
    }
  }
  flushList();

  if (!outHtml.length) {
    return '<article class="document-sheet"><p>Tài liệu Word hiện chưa có nội dung văn bản.</p></article>';
  }
  return `<article class="document-sheet">${outHtml.join('\n')}</article>`;
}

/* ==========================================================================
   Excel (.xlsx) & CSV/TSV Reader
   ========================================================================== */
function colLettersToIndex(cellRef) {
  const m = /^([A-Z]+)/i.exec(String(cellRef || ''));
  if (!m) return -1;
  const letters = m[1].toUpperCase();
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return idx - 1;
}

async function renderXlsxToContainer(arrayBuffer, containerEl) {
  const zip = await extractZipEntries(arrayBuffer);

  // Shared strings
  const sharedStrings = [];
  const sstXml = await zip.readText('xl/sharedStrings.xml');
  if (sstXml) {
    const sstDoc = new DOMParser().parseFromString(sstXml, 'application/xml');
    for (const si of Array.from(sstDoc.getElementsByTagNameNS('*', 'si'))) {
      const textParts = Array.from(si.getElementsByTagNameNS('*', 't')).map((t) => t.textContent || '');
      sharedStrings.push(textParts.join(''));
    }
  }

  // Workbook sheets list
  const sheetsMeta = [];
  const wbXml = await zip.readText('xl/workbook.xml');
  const wbRelsXml = await zip.readText('xl/_rels/workbook.xml.rels');
  const relTargetMap = new Map();

  if (wbRelsXml) {
    const relDoc = new DOMParser().parseFromString(wbRelsXml, 'application/xml');
    for (const rel of Array.from(relDoc.getElementsByTagNameNS('*', 'Relationship'))) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target') || '';
      if (id && target) {
        relTargetMap.set(id, target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`);
      }
    }
  }

  if (wbXml) {
    const wbDoc = new DOMParser().parseFromString(wbXml, 'application/xml');
    const sheetNodes = Array.from(wbDoc.getElementsByTagNameNS('*', 'sheet'));
    sheetNodes.forEach((sn, i) => {
      const name = sn.getAttribute('name') || `Trang tính ${i + 1}`;
      const rId = sn.getAttribute('r:id') || sn.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const path = relTargetMap.get(rId) || `xl/worksheets/sheet${i + 1}.xml`;
      sheetsMeta.push({ name, path });
    });
  }

  if (!sheetsMeta.length) {
    sheetsMeta.push({ name: 'Trang tính 1', path: 'xl/worksheets/sheet1.xml' });
  }

  const parsedSheets = [];
  for (const sm of sheetsMeta) {
    const sheetXml = await zip.readText(sm.path);
    if (!sheetXml) continue;
    const sDoc = new DOMParser().parseFromString(sheetXml, 'application/xml');
    const rowNodes = Array.from(sDoc.getElementsByTagNameNS('*', 'row')).slice(0, 350);
    const matrix = [];
    let maxCols = 0;

    for (const rn of rowNodes) {
      const rowArr = [];
      let fallbackCol = 0;
      for (const cn of Array.from(rn.getElementsByTagNameNS('*', 'c'))) {
        const ref = cn.getAttribute('r');
        const colIdx = ref ? Math.max(0, colLettersToIndex(ref)) : fallbackCol;
        fallbackCol = colIdx + 1;
        const cellType = cn.getAttribute('t') || '';
        let val = '';

        if (cellType === 'inlineStr') {
          val = Array.from(cn.getElementsByTagNameNS('*', 't')).map((t) => t.textContent || '').join('');
        } else {
          const vNode = cn.getElementsByTagNameNS('*', 'v')[0];
          const rawV = vNode ? vNode.textContent || '' : '';
          if (cellType === 's') {
            val = sharedStrings[parseInt(rawV, 10)] ?? '';
          } else if (cellType === 'b') {
            val = rawV === '1' ? 'TRUE' : 'FALSE';
          } else {
            val = rawV;
          }
        }
        rowArr[colIdx] = val;
      }
      if (rowArr.length > maxCols) maxCols = rowArr.length;
      if (rowArr.some((cell) => String(cell ?? '').trim() !== '')) {
        matrix.push(rowArr);
      }
    }
    parsedSheets.push({ name: sm.name, matrix, maxCols });
  }

  if (!parsedSheets.length) {
    throw new Error('Không đọc được trang tính nào trong tệp Excel (.xlsx) này.');
  }

  const buildSheetTableHtml = (sheetObj) => {
    if (!sheetObj.matrix.length) {
      return '<p style="padding:16px;color:var(--text-muted);">Trang tính này chưa có dữ liệu.</p>';
    }
    const cols = Math.max(1, sheetObj.maxCols);
    const rowsHtml = sheetObj.matrix
      .map((row, rIdx) => {
        const tag = rIdx === 0 ? 'th' : 'td';
        let cells = '';
        for (let c = 0; c < cols; c++) {
          cells += `<${tag}>${escapeHTML(row[c] ?? '')}</${tag}>`;
        }
        return `<tr>${cells}</tr>`;
      })
      .join('');
    return `<div class="table-scroll-wrap"><table>${rowsHtml}</table></div>`;
  };

  let tabsBarHtml = '';
  if (parsedSheets.length > 1) {
    tabsBarHtml = `<div class="sheet-tabs-bar">${parsedSheets
      .map(
        (s, idx) =>
          `<button type="button" class="type-pill${idx === 0 ? ' active' : ''}" data-sheet-idx="${idx}">${escapeHTML(s.name)}</button>`
      )
      .join('')}</div>`;
  }

  containerEl.innerHTML = `
    <article class="document-sheet document-sheet-wide">
      ${tabsBarHtml}
      <div id="xlsx-sheet-stage">${buildSheetTableHtml(parsedSheets[0])}</div>
    </article>
  `;

  if (parsedSheets.length > 1) {
    const stage = containerEl.querySelector('#xlsx-sheet-stage');
    containerEl.querySelectorAll('button[data-sheet-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        containerEl.querySelectorAll('button[data-sheet-idx]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const idx = Number(btn.dataset.sheetIdx) || 0;
        stage.innerHTML = buildSheetTableHtml(parsedSheets[idx]);
      });
    });
  }
}

function renderCsvPreviewHtml(csvText, delimiter = ',') {
  const lines = String(csvText ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .slice(0, 350);

  if (!lines.length) {
    return '<article class="document-sheet"><p>Tệp bảng dữ liệu trống.</p></article>';
  }

  const splitRow = (row) => row.split(delimiter).map((cell) => escapeHTML(cell.trim().replace(/^"|"$/g, '')));
  const header = splitRow(lines[0]);
  const bodyRows = lines.slice(1).map((r) => `<tr>${splitRow(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('');

  return `
    <article class="document-sheet document-sheet-wide">
      <div class="table-scroll-wrap">
        <table>
          <thead><tr>${header.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>${bodyRows}</tbody>
        </table>
      </div>
    </article>
  `;
}

/* ==========================================================================
   PowerPoint (.pptx) Slide Reader
   ========================================================================== */
async function renderPptxToHtml(arrayBuffer) {
  const zip = await extractZipEntries(arrayBuffer);
  const slideNames = [...zip.entries.keys()]
    .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
    .sort((a, b) => {
      const na = parseInt(/\d+/.exec(a)?.[0] || '0', 10);
      const nb = parseInt(/\d+/.exec(b)?.[0] || '0', 10);
      return na - nb;
    });

  if (!slideNames.length) {
    throw new Error('Không tìm thấy trang chiếu nào trong tệp PowerPoint (.pptx) này.');
  }

  const slideCards = [];
  for (let i = 0; i < slideNames.length; i++) {
    const slidePath = slideNames[i];
    const slideXml = await zip.readText(slidePath);
    if (!slideXml) continue;

    // Kiểm tra ảnh nhúng trong từng slide
    const slideFile = slidePath.split('/').pop();
    const relXml = await zip.readText(`ppt/slides/_rels/${slideFile}.rels`);
    const slideImagesHtml = [];
    if (relXml) {
      const relDoc = new DOMParser().parseFromString(relXml, 'application/xml');
      for (const rel of Array.from(relDoc.getElementsByTagNameNS('*', 'Relationship'))) {
        const target = rel.getAttribute('Target') || '';
        if (target.includes('media/')) {
          const mediaPath = `ppt/${target.replace(/^(\.\.\/)+/, '')}`;
          const ext = getFileExtension(mediaPath);
          if (IMAGE_EXTS.has(ext)) {
            const bytes = await zip.readBytes(mediaPath);
            if (bytes) {
              const url = createTrackedBlobUrl(bytes, ext);
              slideImagesHtml.push(`<div class="doc-inline-image"><img src="${escapeHTML(url)}" alt="Hình minh họa Slide ${i + 1}" /></div>`);
            }
          }
        }
      }
    }

    const sDoc = new DOMParser().parseFromString(slideXml, 'application/xml');
    const paragraphs = Array.from(sDoc.getElementsByTagNameNS('*', 'p'));
    const lines = [];
    for (const p of paragraphs) {
      const txt = Array.from(p.getElementsByTagNameNS('*', 't'))
        .map((t) => t.textContent || '')
        .join('')
        .trim();
      if (txt) lines.push(txt);
    }

    const heading = lines[0] ? `<h3>${escapeHTML(lines[0])}</h3>` : '';
    const bullets =
      lines.length > 1
        ? `<ul>${lines
            .slice(1)
            .map((l) => `<li>${escapeHTML(l)}</li>`)
            .join('')}</ul>`
        : '';

    slideCards.push(`
      <section class="pptx-slide-card">
        <div class="pptx-slide-num">Trang chiếu ${i + 1} / ${slideNames.length}</div>
        ${heading}
        ${bullets}
        ${slideImagesHtml.join('')}
      </section>
    `);
  }

  return `<div class="pptx-deck-stage">${slideCards.join('\n')}</div>`;
}

/* ==========================================================================
   Markdown (.md) & Plain Text (.txt) Clean Document Reader
   ========================================================================== */
function formatInlineMarkdownSafe(rawLine) {
  const codeSlots = [];
  const withPlaceholders = String(rawLine).replace(/`([^`]+)`/g, (_, code) => {
    const token = `\u0000CODE${codeSlots.length}\u0000`;
    codeSlots.push(`<code>${escapeHTML(code)}</code>`);
    return token;
  });

  let safe = escapeHTML(withPlaceholders);
  safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  safe = safe.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSlots[Number(idx)] || '');
  return safe;
}

export function renderSafeMarkdown(markdownText) {
  const lines = String(markdownText ?? '').replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let inBlock = false;
  let blockBuffer = [];
  let listType = null;
  let tableRows = [];

  const flushList = () => {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  };

  const flushTable = () => {
    if (tableRows.length === 0) return;
    const parseCells = (row) =>
      row
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim());

    const headerCells = parseCells(tableRows[0]);
    let startBodyIdx = 1;
    if (tableRows.length > 1 && /^[\s|:-]+$/.test(tableRows[1])) {
      startBodyIdx = 2;
    }

    let tbl = '<div class="table-scroll-wrap"><table><thead><tr>';
    for (const h of headerCells) {
      tbl += `<th>${formatInlineMarkdownSafe(h)}</th>`;
    }
    tbl += '</tr></thead><tbody>';
    for (let r = startBodyIdx; r < tableRows.length; r++) {
      const cells = parseCells(tableRows[r]);
      tbl += '<tr>';
      for (const c of cells) {
        tbl += `<td>${formatInlineMarkdownSafe(c)}</td>`;
      }
      tbl += '</tr>';
    }
    tbl += '</tbody></table></div>';
    html.push(tbl);
    tableRows = [];
  };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      flushList();
      flushTable();
      if (!inBlock) {
        inBlock = true;
        blockBuffer = [];
      } else {
        html.push(`<blockquote class="formula-box">${escapeHTML(blockBuffer.join('\n')).replace(/\n/g, '<br />')}</blockquote>`);
        inBlock = false;
        blockBuffer = [];
      }
      continue;
    }

    if (inBlock) {
      blockBuffer.push(line);
      continue;
    }

    const trimmed = line.trim();

    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.length > 2) {
      flushList();
      tableRows.push(trimmed);
      continue;
    } else {
      flushTable();
    }

    if (!trimmed) {
      flushList();
      continue;
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      html.push(`<h${level}>${formatInlineMarkdownSafe(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      flushList();
      html.push('<hr />');
      continue;
    }

    if (trimmed.startsWith('>')) {
      flushList();
      const quoteContent = trimmed.replace(/^>\s?/, '');
      html.push(`<blockquote>${formatInlineMarkdownSafe(quoteContent)}</blockquote>`);
      continue;
    }

    const ulMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (ulMatch) {
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${formatInlineMarkdownSafe(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (olMatch) {
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${formatInlineMarkdownSafe(olMatch[1])}</li>`);
      continue;
    }

    flushList();
    html.push(`<p>${formatInlineMarkdownSafe(trimmed)}</p>`);
  }

  if (inBlock && blockBuffer.length) {
    html.push(`<blockquote class="formula-box">${escapeHTML(blockBuffer.join('\n')).replace(/\n/g, '<br />')}</blockquote>`);
  }
  flushList();
  flushTable();

  return `<article class="document-sheet">${html.join('\n')}</article>`;
}

function renderPlainTextSheetHtml(rawText) {
  const paragraphs = String(rawText ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHTML(block).replace(/\n/g, '<br />')}</p>`);

  if (!paragraphs.length) {
    return '<article class="document-sheet"><p>Tệp văn bản trống.</p></article>';
  }
  return `<article class="document-sheet">${paragraphs.join('\n')}</article>`;
}

/* ==========================================================================
   Data Loaders & Main Entry Point
   ========================================================================== */
async function fetchDocumentArrayBuffer(doc) {
  if (doc.fileBuffer instanceof ArrayBuffer) {
    return doc.fileBuffer;
  }
  const session = getOwnerSession();
  if (session && doc.filePath && !(typeof doc.blobUrl === 'string' && doc.blobUrl.startsWith('blob:'))) {
    try {
      return await fetchRepoFileArrayBuffer(session, doc.filePath);
    } catch {
      // Fallback sang static URL nếu có
    }
  }
  const url = resolveSafeDocUrl(doc);
  if (url === '#') {
    throw new Error('Đường dẫn tệp không hợp lệ.');
  }
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Không tải được dữ liệu tệp (HTTP ${res.status}).`);
  }
  return await res.arrayBuffer();
}

async function fetchDocumentText(doc) {
  if (typeof doc.inlineText === 'string') {
    return doc.inlineText;
  }
  const buf = await fetchDocumentArrayBuffer(doc);
  return new TextDecoder('utf-8').decode(buf);
}

async function resolvePlayableUrl(doc, ext) {
  if (typeof doc.blobUrl === 'string' && doc.blobUrl.startsWith('blob:')) {
    return doc.blobUrl;
  }
  const session = getOwnerSession();
  if (session && doc.filePath) {
    try {
      const buf = await fetchRepoFileArrayBuffer(session, doc.filePath);
      return createTrackedBlobUrl(new Uint8Array(buf), ext);
    } catch {
      // Fallback sang static URL
    }
  }
  return resolveSafeDocUrl(doc);
}

export async function renderDocumentPreview(doc, containerEl) {
  cleanupPreviewResources();
  const ext = (doc.format || getFileExtension(doc.fileName)).toLowerCase();
  const safeUrl = resolveSafeDocUrl(doc);
  containerEl.innerHTML = '<div style="padding:36px;text-align:center;">Đang mở tài liệu trực tiếp trên trình duyệt...</div>';

  if (ext === 'pdf') {
    const pdfUrl = await resolvePlayableUrl(doc, 'pdf');
    containerEl.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.className = 'preview-pdf-frame';
    iframe.src = pdfUrl;
    iframe.title = `Đọc trực tiếp PDF: ${doc.title}`;
    containerEl.appendChild(iframe);
    return { hasImageTools: false };
  }

  if (IMAGE_EXTS.has(ext)) {
    const imgUrl = await resolvePlayableUrl(doc, ext);
    containerEl.innerHTML = '';
    const stage = document.createElement('div');
    stage.className = 'preview-image-stage';
    const img = document.createElement('img');
    img.src = imgUrl;
    img.alt = doc.title || doc.fileName;
    img.id = 'preview-zoomable-img';
    stage.appendChild(img);
    containerEl.appendChild(stage);
    return { hasImageTools: true };
  }

  if (ext === 'docx') {
    const buf = await fetchDocumentArrayBuffer(doc);
    containerEl.innerHTML = await renderDocxToHtml(buf);
    return { hasImageTools: false };
  }

  if (ext === 'xlsx') {
    const buf = await fetchDocumentArrayBuffer(doc);
    await renderXlsxToContainer(buf, containerEl);
    return { hasImageTools: false };
  }

  if (ext === 'pptx') {
    const buf = await fetchDocumentArrayBuffer(doc);
    containerEl.innerHTML = await renderPptxToHtml(buf);
    return { hasImageTools: false };
  }

  if (ext === 'csv' || ext === 'tsv') {
    const text = await fetchDocumentText(doc);
    containerEl.innerHTML = renderCsvPreviewHtml(text, ext === 'tsv' ? '\t' : ',');
    return { hasImageTools: false };
  }

  if (ext === 'md') {
    const text = await fetchDocumentText(doc);
    containerEl.innerHTML = renderSafeMarkdown(text);
    return { hasImageTools: false };
  }

  if (ext === 'txt') {
    const text = await fetchDocumentText(doc);
    containerEl.innerHTML = renderPlainTextSheetHtml(text);
    return { hasImageTools: false };
  }

  if (ext === 'doc' || ext === 'xls' || ext === 'ppt') {
    containerEl.innerHTML = `
      <div class="empty-state" style="margin:24px;">
        <h3>Tệp .${escapeHTML(ext)} thuộc định dạng Office 97-2003 cũ</h3>
        <p>Để đọc trực tiếp trên web mà không cần tải về, bạn hãy lưu tệp dưới định dạng mới <strong>.${escapeHTML(ext)}x</strong> (Word <code>.docx</code>, Excel <code>.xlsx</code>, PowerPoint <code>.pptx</code>) hoặc xuất sang <strong>PDF</strong>.</p>
      </div>
    `;
    return { hasImageTools: false };
  }

  containerEl.innerHTML = `
    <div class="empty-state" style="margin:24px;">
      <h3>Định dạng .${escapeHTML(ext)} không nằm trong nhóm tài liệu đọc trực tiếp</h3>
      <p>Hệ thống hỗ trợ mở đọc ngay trên web các tệp thông dụng: <strong>PDF, Word (.docx), Excel (.xlsx, .csv), PowerPoint (.pptx), Hình ảnh (.png, .jpg) và Văn bản (.txt, .md)</strong>.</p>
    </div>
  `;
  return { hasImageTools: false };
}
