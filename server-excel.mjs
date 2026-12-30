import zlib from 'node:zlib';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function isValidMonthKey(value) {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function formatMonthLabel(monthKey) {
  const match = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return String(monthKey || '');
  const idx = Number(match[2]) - 1;
  return `${MONTH_NAMES[idx] || match[2]} ${match[1]}`;
}

export function sanitizeSheetName(rawName, usedNames = new Set()) {
  let name = String(rawName || 'Sheet')
    .replace(/[:\\/?*[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^'+|'+$/g, '');
  if (!name) name = 'Sheet';
  if (name.length > 31) name = name.slice(0, 31).trim();

  let candidate = name;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    const maxBase = 31 - suffix.length;
    candidate = `${name.slice(0, maxBase).trim()}${suffix}`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function neutralizeExcelFormula(value) {
  const str = String(value == null ? '' : value);
  if (!str) return '';
  const first = str.charCodeAt(0);
  // Prefix values starting with =, +, -, @, tab, or CR to prevent spreadsheet formula execution
  if (first === 61 || first === 43 || first === 45 || first === 64 || first === 9 || first === 13) {
    return `'${str}`;
  }
  return str;
}

function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toColumnLetters(indexZeroBased) {
  let n = indexZeroBased + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function extractCreatedDateParts(createdAt) {
  if (typeof createdAt !== 'string' || !createdAt.trim()) {
    return { dateStr: '', monthKey: '' };
  }
  const isoMatch = createdAt.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const monthKey = `${isoMatch[1]}-${isoMatch[2]}`;
    return {
      dateStr: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`,
      monthKey: isValidMonthKey(monthKey) ? monthKey : ''
    };
  }
  const parsed = new Date(createdAt);
  if (Number.isNaN(parsed.getTime())) {
    return { dateStr: '', monthKey: '' };
  }
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const d = String(parsed.getUTCDate()).padStart(2, '0');
  return {
    dateStr: `${y}-${m}-${d}`,
    monthKey: `${y}-${m}`
  };
}

function normalizePaidMonths(raw) {
  if (!Array.isArray(raw)) return [];
  return Array.from(new Set(raw.filter(isValidMonthKey))).sort((a, b) => b.localeCompare(a));
}

function compareBatchOrder(a, b) {
  const rank = { '2028': 1, '2027': 2, '7teen': 3 };
  return (rank[a] || 99) - (rank[b] || 99);
}

/**
 * Builds structured sheet definitions for all registered students grouped month-wise.
 * Each sheet has: { name, columns: [{ header, width, align? }], rows: Array<{ cells, isTotal? }> }
 */
export function buildStudentsWorkbookSheets(students) {
  const safeStudents = Array.isArray(students) ? students.filter(Boolean) : [];
  const usedSheetNames = new Set();

  const normalized = safeStudents.map((stu) => {
    const { dateStr, monthKey } = extractCreatedDateParts(stu.createdAt);
    const paidMonths = normalizePaidMonths(stu.paidMonths);
    const hasActiveResetCode = Boolean(
      stu.hasActiveResetCode ||
      (stu.resetCodeHash && stu.resetCodeSalt && typeof stu.resetCodeExpiresAt === 'number' && stu.resetCodeExpiresAt > Date.now())
    );
    return {
      name: String(stu.name || '').trim() || 'Unnamed Student',
      phone: String(stu.phone || '').trim(),
      batch: String(stu.batch || '').trim() || 'Unknown',
      paidMonths,
      regDate: dateStr,
      regMonth: monthKey,
      hasActiveResetCode
    };
  });

  normalized.sort((a, b) => {
    const regCmp = String(b.regDate || '').localeCompare(String(a.regDate || ''));
    if (regCmp !== 0) return regCmp;
    const batchCmp = compareBatchOrder(a.batch, b.batch);
    if (batchCmp !== 0) return batchCmp;
    return a.name.localeCompare(b.name);
  });

  const monthSet = new Set();
  let hasUnassigned = false;
  normalized.forEach((stu) => {
    if (stu.regMonth) monthSet.add(stu.regMonth);
    stu.paidMonths.forEach((m) => monthSet.add(m));
    if (!stu.regMonth && stu.paidMonths.length === 0) {
      hasUnassigned = true;
    }
  });

  const sortedMonths = Array.from(monthSet).sort((a, b) => b.localeCompare(a));

  const summaryRows = [];
  const monthSheets = [];

  let sumPaid = 0;
  let sumUnpaid = 0;
  let sumNewReg = 0;
  let sum2028 = 0;
  let sum2027 = 0;
  let sum7teen = 0;

  sortedMonths.forEach((monthKey) => {
    const label = formatMonthLabel(monthKey);
    const entries = normalized
      .filter((stu) => stu.paidMonths.includes(monthKey) || stu.regMonth === monthKey)
      .map((stu) => ({
        ...stu,
        paidForMonth: stu.paidMonths.includes(monthKey),
        registeredInMonth: stu.regMonth === monthKey
      }));

    entries.sort((a, b) => {
      if (a.paidForMonth !== b.paidForMonth) return a.paidForMonth ? -1 : 1;
      const batchCmp = compareBatchOrder(a.batch, b.batch);
      if (batchCmp !== 0) return batchCmp;
      return a.name.localeCompare(b.name);
    });

    const paidCount = entries.filter((e) => e.paidForMonth).length;
    const unpaidCount = entries.length - paidCount;
    const newRegCount = entries.filter((e) => e.registeredInMonth).length;
    const count2028 = entries.filter((e) => e.batch === '2028').length;
    const count2027 = entries.filter((e) => e.batch === '2027').length;
    const count7teen = entries.filter((e) => e.batch === '7teen').length;

    sumPaid += paidCount;
    sumUnpaid += unpaidCount;
    sumNewReg += newRegCount;
    sum2028 += count2028;
    sum2027 += count2027;
    sum7teen += count7teen;

    summaryRows.push({
      cells: [
        label,
        monthKey,
        entries.length,
        paidCount,
        unpaidCount,
        newRegCount,
        count2028,
        count2027,
        count7teen
      ]
    });

    monthSheets.push({
      name: sanitizeSheetName(label, usedSheetNames),
      columns: [
        { header: '#', width: 6, align: 'center' },
        { header: 'Student Name', width: 28 },
        { header: 'Phone Number', width: 16, align: 'center' },
        { header: 'Batch', width: 10, align: 'center' },
        { header: 'Access Status', width: 22, align: 'center' },
        { header: 'Paid for Month', width: 15, align: 'center' },
        { header: 'Registered Date', width: 16, align: 'center' },
        { header: 'All Paid Months', width: 32 },
        { header: 'Reset Code Active', width: 18, align: 'center' }
      ],
      rows: entries.map((stu, idx) => ({
        cells: [
          idx + 1,
          stu.name,
          stu.phone,
          stu.batch,
          stu.paidForMonth ? 'Paid' : 'Registered (Unpaid)',
          stu.paidForMonth ? 'Yes' : 'No',
          stu.regDate || '—',
          stu.paidMonths.length > 0 ? stu.paidMonths.map(formatMonthLabel).join(', ') : 'None',
          stu.hasActiveResetCode ? 'Yes' : 'No'
        ]
      }))
    });
  });

  if (hasUnassigned) {
    const unassigned = normalized.filter((stu) => !stu.regMonth && stu.paidMonths.length === 0);
    monthSheets.push({
      name: sanitizeSheetName('Unassigned', usedSheetNames),
      columns: [
        { header: '#', width: 6, align: 'center' },
        { header: 'Student Name', width: 28 },
        { header: 'Phone Number', width: 16, align: 'center' },
        { header: 'Batch', width: 10, align: 'center' },
        { header: 'Access Status', width: 22, align: 'center' },
        { header: 'Registered Date', width: 16, align: 'center' },
        { header: 'Reset Code Active', width: 18, align: 'center' }
      ],
      rows: unassigned.map((stu, idx) => ({
        cells: [
          idx + 1,
          stu.name,
          stu.phone,
          stu.batch,
          'Registered (Unpaid)',
          stu.regDate || '—',
          stu.hasActiveResetCode ? 'Yes' : 'No'
        ]
      }))
    });
  }

  const summarySheet = {
    name: sanitizeSheetName('Monthly Summary', usedSheetNames),
    columns: [
      { header: 'Month', width: 20 },
      { header: 'Month Key', width: 13, align: 'center' },
      { header: 'Total Students', width: 15, align: 'center' },
      { header: 'Paid Students', width: 15, align: 'center' },
      { header: 'Unpaid (Reg.)', width: 15, align: 'center' },
      { header: 'New Registrations', width: 18, align: 'center' },
      { header: 'Batch 2028', width: 12, align: 'center' },
      { header: 'Batch 2027', width: 12, align: 'center' },
      { header: 'Batch 7teen', width: 12, align: 'center' }
    ],
    rows: sortedMonths.length > 0
      ? [
          ...summaryRows,
          {
            isTotal: true,
            cells: [
              'Total (Unique / Sum)',
              `${normalized.length} unique`,
              sumPaid + sumUnpaid,
              sumPaid,
              sumUnpaid,
              sumNewReg,
              sum2028,
              sum2027,
              sum7teen
            ]
          }
        ]
      : []
  };

  const allStudentsSheet = {
    name: sanitizeSheetName('All Students', usedSheetNames),
    columns: [
      { header: '#', width: 6, align: 'center' },
      { header: 'Student Name', width: 28 },
      { header: 'Phone Number', width: 16, align: 'center' },
      { header: 'Batch', width: 10, align: 'center' },
      { header: 'Registered Date', width: 16, align: 'center' },
      { header: 'Registered Month', width: 18, align: 'center' },
      { header: 'Paid Months', width: 34 },
      { header: 'Paid Months Count', width: 18, align: 'center' },
      { header: 'Reset Code Active', width: 18, align: 'center' }
    ],
    rows: normalized.map((stu, idx) => ({
      cells: [
        idx + 1,
        stu.name,
        stu.phone,
        stu.batch,
        stu.regDate || '—',
        stu.regMonth ? formatMonthLabel(stu.regMonth) : '—',
        stu.paidMonths.length > 0 ? stu.paidMonths.map(formatMonthLabel).join(', ') : 'None',
        stu.paidMonths.length,
        stu.hasActiveResetCode ? 'Yes' : 'No'
      ]
    }))
  };

  return [summarySheet, allStudentsSheet, ...monthSheets];
}

function buildWorksheetXml(sheet) {
  const colsXml = sheet.columns
    .map((col, idx) => {
      const colNum = idx + 1;
      return `<col min="${colNum}" max="${colNum}" width="${col.width || 16}" customWidth="1"/>`;
    })
    .join('');

  const lastCol = toColumnLetters(Math.max(sheet.columns.length - 1, 0));
  const lastRow = sheet.rows.length + 1;

  const headerCells = sheet.columns
    .map((col, idx) => {
      const ref = `${toColumnLetters(idx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXml(col.header)}</t></is></c>`;
    })
    .join('');
  const rowsXml = [`<row r="1" ht="24" customHeight="1">${headerCells}</row>`];

  sheet.rows.forEach((rowObj, rowIdx) => {
    const excelRow = rowIdx + 2;
    const isAlt = rowIdx % 2 === 1;
    const isTotal = Boolean(rowObj.isTotal);

    const cellsXml = rowObj.cells
      .map((value, colIdx) => {
        const ref = `${toColumnLetters(colIdx)}${excelRow}`;
        const align = sheet.columns[colIdx] && sheet.columns[colIdx].align === 'center' ? 'center' : 'left';
        let styleIdx = 2; // regular left
        if (isTotal) {
          styleIdx = align === 'center' ? 7 : 6;
        } else if (isAlt) {
          styleIdx = align === 'center' ? 5 : 4;
        } else {
          styleIdx = align === 'center' ? 3 : 2;
        }

        if (typeof value === 'number' && Number.isFinite(value)) {
          return `<c r="${ref}" s="${styleIdx}"><v>${value}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="${styleIdx}"><is><t xml:space="preserve">${escapeXml(neutralizeExcelFormula(value))}</t></is></c>`;
      })
      .join('');
    rowsXml.push(`<row r="${excelRow}" ht="20" customHeight="1">${cellsXml}</row>`);
  });

  const autoFilterXml = sheet.rows.length > 0
    ? `<autoFilter ref="A1:${lastCol}${lastRow}"/>`
    : `<autoFilter ref="A1:${lastCol}1"/>`;

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<dimension ref="A1:${lastCol}${lastRow}"/>`,
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
    '<sheetFormatPr defaultRowHeight="20"/>',
    `<cols>${colsXml}</cols>`,
    `<sheetData>${rowsXml.join('')}</sheetData>`,
    autoFilterXml,
    '</worksheet>'
  ].join('');
}

function buildStylesXml() {
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<fonts count="3">',
    '<font><sz val="10.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font>',
    '<font><b/><sz val="10.5"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
    '<font><b/><sz val="10.5"/><color rgb="FF0F172A"/><name val="Calibri"/></font>',
    '</fonts>',
    '<fills count="5">',
    '<fill><patternFill patternType="none"/></fill>',
    '<fill><patternFill patternType="gray125"/></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>',
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>',
    '</fills>',
    '<borders count="2">',
    '<border><left/><right/><top/><bottom/><diagonal/></border>',
    '<border>',
    '<left style="thin"><color rgb="FFCBD5E1"/></left>',
    '<right style="thin"><color rgb="FFCBD5E1"/></right>',
    '<top style="thin"><color rgb="FFCBD5E1"/></top>',
    '<bottom style="thin"><color rgb="FFCBD5E1"/></bottom>',
    '<diagonal/>',
    '</border>',
    '</borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    '<cellXfs count="8">',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>',
    '<xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>',
    '</cellXfs>',
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>'
  ].join('');
}

function getDosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getUTCFullYear());
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hours = date.getUTCHours();
  const mins = date.getUTCMinutes();
  const secs = Math.floor(date.getUTCSeconds() / 2);
  return {
    dosTime: (hours << 11) | (mins << 5) | secs,
    dosDate: ((year - 1980) << 9) | (month << 5) | day
  };
}

function buildZipBuffer(entries) {
  const { dosTime, dosDate } = getDosDateTime(new Date());
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  entries.forEach((entry) => {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const checksum = crc32(dataBuf);
    const compressed = zlib.deflateRawSync(dataBuf, { level: 6 });

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk number
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  });

  const centralDirBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirBuf, eocd]);
}

/**
 * Generates an OpenXML .xlsx Buffer from sheet definitions.
 */
export function buildXlsxBuffer(sheets) {
  const sheetList = Array.isArray(sheets) && sheets.length > 0
    ? sheets
    : [{ name: 'Sheet1', columns: [{ header: 'Info', width: 20 }], rows: [] }];

  const contentTypesOverrides = sheetList
    .map((_, idx) => `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('');

  const contentTypesXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    contentTypesOverrides,
    '</Types>'
  ].join('');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
    '</Relationships>'
  ].join('');

  const workbookSheetsXml = sheetList
    .map((sheet, idx) => `<sheet name="${escapeXml(sheet.name)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`)
    .join('');

  const workbookXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
    `<sheets>${workbookSheetsXml}</sheets>`,
    '</workbook>'
  ].join('');

  const workbookRelsEntries = sheetList
    .map((_, idx) => `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`);
  workbookRelsEntries.push(
    `<Relationship Id="rId${sheetList.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
  );

  const workbookRelsXml = [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    workbookRelsEntries.join(''),
    '</Relationships>'
  ].join('');

  const zipEntries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRelsXml },
    { name: 'xl/styles.xml', data: buildStylesXml() },
    ...sheetList.map((sheet, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      data: buildWorksheetXml(sheet)
    }))
  ];

  return buildZipBuffer(zipEntries);
}
