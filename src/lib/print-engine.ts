import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import JSZip from 'jszip';
import { computeFittedTypography } from './fitting-engine';
import type { CanvasElement, OrderRecord } from './types';

const MM_TO_PT = 72 / 25.4;

function hexToRgb(hex: string) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return rgb(0.08, 0.09, 0.1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(
    Number.isNaN(r) ? 0.08 : r,
    Number.isNaN(g) ? 0.09 : g,
    Number.isNaN(b) ? 0.1 : b
  );
}

function interpolateVariables(
  template: string,
  row?: Record<string, string>
): string {
  if (!row) return template;
  return template.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_, key) => {
    const trimmed = String(key).trim();
    return row[trimmed] !== undefined ? String(row[trimmed]) : `{{${trimmed}}}`;
  });
}

/**
 * Generates a single high-resolution, print-ready PDF page with bleed & crop marks.
 */
export async function generatePrintReadyPdf(params: {
  order: OrderRecord;
  elements: CanvasElement[];
  variableRow?: Record<string, string>;
  rowLabel?: string;
}): Promise<Uint8Array> {
  const { order, elements, variableRow, rowLabel } = params;
  const product = order.product;
  const bleedMm = product?.print_zone_json?.bleedMm ?? 3;
  const trimW = order.config_json.widthMm;
  const trimH = order.config_json.heightMm;

  const totalW = (trimW + bleedMm * 2) * MM_TO_PT;
  const totalH = (trimH + bleedMm * 2) * MM_TO_PT;
  const bleedPt = bleedMm * MM_TO_PT;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${order.order_number} Print-Ready Output`);
  pdfDoc.setSubject(
    `Division: ${product?.division?.name ?? 'Custom Print'} | Bleed: ${bleedMm}mm | 300 DPI Vector`
  );

  const page = pdfDoc.addPage([totalW, totalH]);
  const fontSans = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);

  // Subtle background trim boundary & bleed crop marks
  page.drawRectangle({
    x: 0,
    y: 0,
    width: totalW,
    height: totalH,
    color: rgb(1, 1, 1),
  });

  // Crop marks at trim corners when bleed > 0
  if (bleedMm > 0) {
    const markLen = Math.min(bleedPt * 0.75, 10);
    const markColor = rgb(0.1, 0.1, 0.1);
    const trimX1 = bleedPt;
    const trimY1 = bleedPt;
    const trimX2 = totalW - bleedPt;
    const trimY2 = totalH - bleedPt;

    const lines = [
      // Bottom-left
      [trimX1 - markLen, trimY1, trimX1 - 1, trimY1],
      [trimX1, trimY1 - markLen, trimX1, trimY1 - 1],
      // Bottom-right
      [trimX2 + 1, trimY1, trimX2 + markLen, trimY1],
      [trimX2, trimY1 - markLen, trimX2, trimY1 - 1],
      // Top-left
      [trimX1 - markLen, trimY2, trimX1 - 1, trimY2],
      [trimX1, trimY2 + 1, trimX1, trimY2 + markLen],
      // Top-right
      [trimX2 + 1, trimY2, trimX2 + markLen, trimY2],
      [trimX2, trimY2 + 1, trimX2, trimY2 + markLen],
    ];
    for (const [x1, y1, x2, y2] of lines) {
      page.drawLine({
        start: { x: x1, y: y1 },
        end: { x: x2, y: y2 },
        thickness: 0.5,
        color: markColor,
      });
    }
  }

  // Render each constrained element inside trim coordinates
  for (const el of elements) {
    const xPt = (bleedMm + el.xMm) * MM_TO_PT;
    // PDF origin is bottom-left; canvas origin is top-left
    const yTopPt = totalH - (bleedMm + el.yMm) * MM_TO_PT;
    const boxHPt = el.heightMm * MM_TO_PT;

    if (el.type === 'logo' && el.imageDataUrl) {
      try {
        const base64 = el.imageDataUrl.split(',')[1];
        if (base64) {
          const imgBytes = Uint8Array.from(Buffer.from(base64, 'base64'));
          const isPng = el.imageDataUrl.includes('image/png');
          const embedded = isPng
            ? await pdfDoc.embedPng(imgBytes)
            : await pdfDoc.embedJpg(imgBytes);
          page.drawImage(embedded, {
            x: xPt,
            y: yTopPt - boxHPt,
            width: el.widthMm * MM_TO_PT,
            height: boxHPt,
            rotate: degrees(-el.rotationDeg),
          });
        }
      } catch {
        // Skip malformed image gracefully
      }
      continue;
    }

    const resolvedText = interpolateVariables(el.content, variableRow);
    const rules = product?.fitting_rules_json ?? {
      minFontSize: 7,
      maxFontSize: 72,
      allowShrinkToFit: true,
      defaultTracking: 0,
    };

    const fitted = computeFittedTypography({
      text: resolvedText,
      boxWidthMm: el.widthMm,
      boxHeightMm: el.heightMm,
      desiredFontSizePt: el.fontSizePt,
      desiredTrackingEm: el.trackingEm,
      shrinkToFit: el.shrinkToFit,
      rules,
    });

    const chosenFont = el.fontFamily === 'IBM Plex Mono' ? fontMono : fontSans;

    page.drawText(resolvedText, {
      x: xPt,
      y: yTopPt - fitted.fontSizePt * 1.05,
      size: fitted.fontSizePt,
      font: chosenFont,
      color: hexToRgb(el.colorHex),
      rotate: degrees(-el.rotationDeg),
      maxWidth: el.widthMm * MM_TO_PT,
    });
  }

  // Production slug footer in bleed margin (outside trim)
  if (bleedMm >= 2) {
    page.drawText(
      `${order.order_number} | ${trimW}x${trimH}mm | ${order.config_json.materialId}${
        rowLabel ? ` | ${rowLabel}` : ''
      }`,
      {
        x: bleedPt,
        y: 2,
        size: 5,
        font: fontMono,
        color: rgb(0.45, 0.45, 0.45),
      }
    );
  }

  return pdfDoc.save();
}

/**
 * Packages the complete OrderID_ProductType_Date_Output ZIP archive (§ 07).
 */
export async function buildOrderPrintPackZip(params: {
  order: OrderRecord;
  elements: CanvasElement[];
  csvRows?: Array<Record<string, string>>;
  uploadedFileName?: string | null;
  uploadedFileData?: string | null;
}): Promise<{ filename: string; buffer: Buffer }> {
  const { order, elements, csvRows, uploadedFileName, uploadedFileData } = params;
  const datePart = new Date(order.created_at).toISOString().slice(0, 10);
  const productSlug = (order.product?.slug ?? 'custom-print').replace(/[^a-zA-Z0-9-_]/g, '_');
  const folderName = `${order.order_number}_${productSlug}_${datePart}_Output`;

  const zip = new JSZip();
  const root = zip.folder(folderName)!;

  // 1. Primary print-ready PDF
  const primaryPdf = await generatePrintReadyPdf({ order, elements });
  root.file(`${order.order_number}_print_ready_300dpi.pdf`, primaryPdf);

  // 2. Uploaded customer artwork if present
  if (uploadedFileName && uploadedFileData && uploadedFileData.includes(',')) {
    const base64 = uploadedFileData.split(',')[1];
    if (base64) {
      root.file(`customer_upload_${uploadedFileName}`, Buffer.from(base64, 'base64'));
    }
  }

  // 3. Per-row CSV variable-data output files (§ 07)
  if (csvRows && csvRows.length > 0) {
    const mergeFolder = root.folder('variable_data_rows')!;
    const limit = Math.min(csvRows.length, 200); // guard serverless memory
    for (let i = 0; i < limit; i++) {
      const row = csvRows[i];
      const rowPdf = await generatePrintReadyPdf({
        order,
        elements,
        variableRow: row,
        rowLabel: `ROW_${String(i + 1).padStart(4, '0')}`,
      });
      mergeFolder.file(
        `${order.order_number}_row_${String(i + 1).padStart(4, '0')}.pdf`,
        rowPdf
      );
    }
  }

  // 4. Xero-ready accounting JSON & production manifest
  root.file(
    'production_manifest.json',
    JSON.stringify(
      {
        orderNumber: order.order_number,
        product: order.product?.name,
        division: order.product?.division?.name,
        configuration: order.config_json,
        pricing: order.pricing_json,
        variableDataRowCount: csvRows?.length ?? 0,
        generatedAt: new Date().toISOString(),
      },
      null,
      2
    )
  );
  root.file('xero_invoice_payload.json', JSON.stringify(order.xero_payload_json, null, 2));

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { filename: `${folderName}.zip`, buffer };
}

/**
 * Generates a downloadable VAT-inclusive customer invoice PDF (§ 10).
 */
export async function generateInvoicePdf(order: OrderRecord): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let y = 780;
  page.drawText('PRINTFORGE STUDIO — TAX INVOICE', {
    x: 50,
    y,
    size: 18,
    font: fontBold,
    color: rgb(0.08, 0.09, 0.1),
  });
  y -= 24;
  page.drawText(`Invoice / Order #: ${order.order_number}`, { x: 50, y, size: 11, font: fontReg });
  y -= 16;
  page.drawText(`Date: ${new Date(order.created_at).toISOString().slice(0, 10)}`, {
    x: 50,
    y,
    size: 11,
    font: fontReg,
  });
  y -= 16;
  page.drawText(
    `Customer: ${order.customer?.full_name ?? 'Customer'} (${order.customer?.email ?? ''})`,
    { x: 50, y, size: 11, font: fontReg }
  );
  y -= 16;
  page.drawText(`Payment Ref: ${order.payment_ref} (${order.payment_status})`, {
    x: 50,
    y,
    size: 10,
    font: fontReg,
  });

  y -= 36;
  page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.8, 0.8, 0.8) });
  y -= 24;

  const p = order.pricing_json;
  const c = order.config_json;
  page.drawText(`Product: ${order.product?.name ?? 'Custom Print Product'}`, {
    x: 50,
    y,
    size: 12,
    font: fontBold,
  });
  y -= 18;
  page.drawText(
    `Specs: ${c.widthMm} x ${c.heightMm} mm | Material: ${c.materialId} | Finish: ${c.finishId} | Qty: ${c.quantity}`,
    { x: 50, y, size: 10, font: fontReg }
  );
  y -= 24;
  page.drawText(`Setup Fee: GBP ${p.setupFee.toFixed(2)}`, { x: 50, y, size: 11, font: fontReg });
  y -= 16;
  page.drawText(
    `Unit Rate (after ${p.discountPct}% volume discount): GBP ${p.discountedUnitPrice.toFixed(4)}`,
    { x: 50, y, size: 11, font: fontReg }
  );
  y -= 16;
  page.drawText(`Subtotal (ex VAT): GBP ${p.subtotalExVat.toFixed(2)}`, {
    x: 50,
    y,
    size: 11,
    font: fontReg,
  });
  y -= 16;
  page.drawText(`VAT (${(p.vatRate * 100).toFixed(0)}%): GBP ${p.vatAmount.toFixed(2)}`, {
    x: 50,
    y,
    size: 11,
    font: fontReg,
  });
  y -= 22;
  page.drawText(`Total Paid (inc VAT): GBP ${p.totalIncVat.toFixed(2)}`, {
    x: 50,
    y,
    size: 14,
    font: fontBold,
    color: rgb(0.76, 0.35, 0.17),
  });

  return pdfDoc.save();
}
