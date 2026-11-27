import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { formatBDT, formatDateDisplay, formatNumber, todayISO } from './formatters';

export interface ExportSummaryItem {
  label: string;
  value: string | number;
  isCurrency?: boolean;
  highlight?: 'green' | 'orange' | 'red' | 'neutral';
}

export interface ExportSectionTable {
  title: string;
  headers: string[];
  rows: (string | number)[][];
}

export interface ExcelExportOptions {
  filename: string;
  businessName: string;
  reportTitle: string;
  dateRangeLabel: string;
  summaryItems?: ExportSummaryItem[];
  mainSheetName: string;
  headers: string[];
  rows: (string | number)[][];
  extraSheets?: ExportSectionTable[];
}

export interface PdfExportOptions {
  filename: string;
  businessName: string;
  businessAddress?: string;
  businessPhone?: string;
  reportTitle: string;
  dateRangeLabel: string;
  footerNote?: string;
  summaryItems?: ExportSummaryItem[];
  headers: string[];
  rows: (string | number)[][];
  extraSections?: ExportSectionTable[];
}

function escapeHtml(input: string | number): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatCellValue(cell: string | number): string {
  if (typeof cell === 'number') {
    return formatNumber(cell);
  }
  return String(cell ?? '-');
}

export function exportToExcel(options: ExcelExportOptions): void {
  const {
    filename,
    businessName,
    reportTitle,
    dateRangeLabel,
    summaryItems,
    mainSheetName,
    headers,
    rows,
    extraSheets,
  } = options;

  const wb = XLSX.utils.book_new();

  const buildSheet = (
    sheetTitle: string,
    sheetHeaders: string[],
    sheetRows: (string | number)[][],
    includeSummary: boolean
  ) => {
    const aoa: (string | number)[][] = [
      [businessName],
      [sheetTitle],
      [`সময়কাল: ${dateRangeLabel}`, `তৈরির তারিখ: ${formatDateDisplay(todayISO())}`],
      [],
    ];

    if (includeSummary && summaryItems && summaryItems.length > 0) {
      aoa.push(['সারসংক্ষেপ (Summary)', 'পরিমাণ']);
      summaryItems.forEach((item) => {
        aoa.push([
          item.label,
          typeof item.value === 'number' && item.isCurrency ? Number(item.value.toFixed(2)) : item.value,
        ]);
      });
      aoa.push([]);
    }

    aoa.push(sheetHeaders);
    sheetRows.forEach((row) => {
      aoa.push(row.map((cell) => (typeof cell === 'number' ? Number(cell.toFixed(2)) : cell)));
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const colCount = Math.max(sheetHeaders.length, 2);
    const colWidths: XLSX.ColInfo[] = [];
    for (let c = 0; c < colCount; c++) {
      let maxLen = 12;
      aoa.forEach((r) => {
        const val = r[c] !== undefined ? String(r[c]) : '';
        if (val.length + 4 > maxLen) maxLen = Math.min(44, val.length + 4);
      });
      colWidths.push({ wch: maxLen });
    }
    ws['!cols'] = colWidths;
    return ws;
  };

  const mainWs = buildSheet(reportTitle, headers, rows, true);
  XLSX.utils.book_append_sheet(wb, mainWs, mainSheetName.slice(0, 31));

  if (extraSheets && extraSheets.length > 0) {
    extraSheets.forEach((extra, idx) => {
      const ws = buildSheet(extra.title, extra.headers, extra.rows, false);
      const safeName = (extra.title || `Sheet_${idx + 2}`).replace(/[\\/?*[\]:]/g, '').slice(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, safeName || `Sheet_${idx + 2}`);
    });
  }

  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export async function exportReportToPDF(options: PdfExportOptions): Promise<void> {
  const {
    filename,
    businessName,
    businessAddress,
    businessPhone,
    reportTitle,
    dateRangeLabel,
    footerNote,
    summaryItems,
    headers,
    rows,
    extraSections,
  } = options;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px'; // A4 width at 96 DPI
  container.style.backgroundColor = '#FFFFFF';
  container.style.color = '#1E2421';
  container.style.padding = '36px';
  container.style.fontFamily = "'Hind Siliguri', 'Plus Jakarta Sans', system-ui, sans-serif";
  container.style.boxSizing = 'border-box';
  container.style.zIndex = '-1';

  const summaryHtml =
    summaryItems && summaryItems.length > 0
      ? `
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:20px;">
        ${summaryItems
          .map((item) => {
            const bg =
              item.highlight === 'green'
                ? '#ECFDF5'
                : item.highlight === 'orange'
                ? '#FFF7ED'
                : item.highlight === 'red'
                ? '#FEF2F2'
                : '#FAF8F3';
            const color =
              item.highlight === 'green'
                ? '#14452F'
                : item.highlight === 'orange'
                ? '#D96B27'
                : item.highlight === 'red'
                ? '#B91C1C'
                : '#1E2421';
            const valText =
              typeof item.value === 'number' && item.isCurrency
                ? formatBDT(item.value)
                : String(item.value);
            return `
              <div style="background:${bg};border:1px solid #E6E0D4;border-radius:10px;padding:10px 12px;">
                <div style="font-size:11px;color:#5B645E;margin-bottom:3px;">${escapeHtml(item.label)}</div>
                <div style="font-size:15px;font-weight:700;color:${color};font-variant-numeric:tabular-nums;">${escapeHtml(valText)}</div>
              </div>
            `;
          })
          .join('')}
      </div>`
      : '';

  const buildTableHtml = (title: string | null, tHeaders: string[], tRows: (string | number)[][]) => {
    const isNumericCol = (colIdx: number) =>
      colIdx > 0 && tRows.some((r) => typeof r[colIdx] === 'number');
    return `
    <div style="margin-bottom:22px;">
      ${title ? `<h3 style="font-size:14px;font-weight:700;color:#14452F;margin:0 0 8px 0;">${escapeHtml(title)}</h3>` : ''}
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <thead>
          <tr style="background:#14452F;color:#FFFFFF;">
            ${tHeaders
              .map(
                (h, i) =>
                  `<th style="padding:8px 10px;text-align:${isNumericCol(i) ? 'right' : 'left'};font-weight:600;border:1px solid #14452F;">${escapeHtml(h)}</th>`
              )
              .join('')}
          </tr>
        </thead>
        <tbody>
          ${
            tRows.length === 0
              ? `<tr><td colspan="${tHeaders.length}" style="padding:18px;text-align:center;color:#5B645E;border:1px solid #E6E0D4;">নির্বাচিত সময়সীমায় কোনো তথ্য পাওয়া যায়নি</td></tr>`
              : tRows
                  .map(
                    (row, rIdx) => `
                <tr style="background:${rIdx % 2 === 0 ? '#FFFFFF' : '#FAF8F3'};">
                  ${row
                    .map(
                      (cell, cIdx) => `
                    <td style="padding:7px 10px;text-align:${
                      cIdx === 0 || typeof cell !== 'number' ? 'left' : 'right'
                    };border:1px solid #E6E0D4;font-variant-numeric:tabular-nums;${
                        typeof cell === 'number' ? 'font-weight:600;' : ''
                      }">${escapeHtml(formatCellValue(cell))}</td>
                  `
                    )
                    .join('')}
                </tr>
              `
                  )
                  .join('')
          }
        </tbody>
      </table>
    </div>
  `;
  };

  const extraHtml =
    extraSections && extraSections.length > 0
      ? extraSections.map((s) => buildTableHtml(s.title, s.headers, s.rows)).join('')
      : '';

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #14452F;padding-bottom:14px;margin-bottom:18px;">
      <div>
        <h1 style="margin:0;font-size:21px;font-weight:800;color:#14452F;">${escapeHtml(businessName)}</h1>
        ${
          businessAddress || businessPhone
            ? `<p style="margin:3px 0 0 0;font-size:11px;color:#5B645E;">${escapeHtml(
                [businessAddress, businessPhone].filter(Boolean).join(' · ')
              )}</p>`
            : ''
        }
        <p style="margin:6px 0 0 0;font-size:14px;font-weight:700;color:#D96B27;">${escapeHtml(reportTitle)}</p>
      </div>
      <div style="text-align:right;font-size:11px;color:#5B645E;line-height:1.6;">
        <div><strong>সময়কাল:</strong> ${escapeHtml(dateRangeLabel)}</div>
        <div><strong>রিপোর্ট তারিখ:</strong> ${escapeHtml(formatDateDisplay(todayISO()))}</div>
      </div>
    </div>
    ${summaryHtml}
    ${buildTableHtml(null, headers, rows)}
    ${extraHtml}
    <div style="margin-top:20px;padding-top:10px;border-top:1px solid #E6E0D4;display:flex;justify-content:space-between;font-size:11px;color:#5B645E;">
      <span>${escapeHtml(footerNote || 'Sabbir Shop: Healthy Bites — আর্থিক হিসাব বিবরণী')}</span>
      <span>তৈরি: ${escapeHtml(formatDateDisplay(todayISO()))}</span>
    </div>
  `;

  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#FFFFFF',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const contentWidth = pageWidth - margin * 2;
    const imgHeight = (canvas.height * contentWidth) / canvas.width;

    let heightLeft = imgHeight;
    let position = margin;

    pdf.addImage(imgData, 'PNG', margin, position, contentWidth, imgHeight);
    heightLeft -= pageHeight - margin * 2;

    while (heightLeft > 0) {
      position = heightLeft - imgHeight + margin;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', margin, position, contentWidth, imgHeight);
      heightLeft -= pageHeight - margin * 2;
    }

    pdf.save(`${filename}.pdf`);
  } finally {
    document.body.removeChild(container);
  }
}
