import PDFDocument from "pdfkit";

function formatDateId(d) {
  if (!d) return "-";
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return "-";
  return dt.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
}

function formatMoney(amount, currency = "USD") {
  const num = Number(amount || 0);
  if (currency === "IDR") {
    return `Rp ${num.toLocaleString("id-ID")}`;
  }
  return `${currency} ${num.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
}

export function buildContractVariables({
  tenant,
  crew,
  assignment,
  vessel,
  principal,
  rank,
  passportDoc,
  seamanBookDoc,
  contractNumber,
  wagePayload
}) {
  let customObj = {};
  try {
    customObj = JSON.parse(crew?.customData || "{}");
  } catch {}

  const currency = String(wagePayload?.currency || "USD").toUpperCase();
  const basic = Number(wagePayload?.basic || 0);
  const overtime = Number(wagePayload?.overtime || 0);
  const leavePay = Number(wagePayload?.leavePay || 0);
  const totalMonthly = basic + overtime + leavePay;

  const flat = {
    "tenant.name": tenant?.name || "Crewing Agency",
    "contract.number": contractNumber || "SEA/DRAFT",
    "contract.generated_date": formatDateId(new Date()),

    "crew.full_name": crew?.fullName || "-",
    "crew.crew_code": crew?.crewCode || "-",
    "crew.birth_place": crew?.birthPlace || "-",
    "crew.birth_date": formatDateId(crew?.birthDate),
    "crew.address": crew?.address || "-",
    "crew.passport_no": crew?.passportNo || passportDoc?.docNumber || "-",
    "crew.passport_expiry": formatDateId(passportDoc?.expiryDate),
    "crew.seaman_book_no": crew?.seamanBookNo || seamanBookDoc?.docNumber || "-",
    "crew.seaman_book_expiry": formatDateId(seamanBookDoc?.expiryDate),
    "crew.next_of_kin_name": crew?.nextOfKinName || "-",
    "crew.next_of_kin_phone": crew?.nextOfKinPhone || "-",

    "principal.name": principal?.name || "-",
    "vessel.name": vessel?.name || "-",
    "vessel.imo_number": vessel?.imoNumber || "-",
    "vessel.flag": vessel?.flag || "-",
    "vessel.vessel_type": vessel?.vesselType || "-",
    "assignment.rank_name": rank?.name || "-",
    "assignment.sign_on_date": formatDateId(assignment?.plannedSignOnDate),
    "assignment.sign_off_date": formatDateId(assignment?.plannedSignOffDate),
    "assignment.duration_months": String(assignment?.contractDurationMonths ?? "-"),
    "assignment.embarkation_port": assignment?.embarkationPort || "-",

    "wage.currency": currency,
    "wage.basic": formatMoney(basic, currency),
    "wage.overtime": formatMoney(overtime, currency),
    "wage.leave_pay": formatMoney(leavePay, currency),
    "wage.total_monthly": formatMoney(totalMonthly, currency)
  };

  for (const [k, v] of Object.entries(customObj || {})) {
    flat[`crew.custom.${k}`] = String(v ?? "-");
  }

  return {
    flat,
    wageSummary: { currency, basic, overtime, leavePay, totalMonthly }
  };
}

export function renderHtmlTemplate(htmlTemplate, varsMap) {
  return String(htmlTemplate || "").replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_match, key) => {
    const val = varsMap[key];
    return val !== undefined ? escapeHtml(val) : `[${key}]`;
  });
}

export async function generateNextContractNumber(
  tx,
  tenantId,
  tenantCode = "KNT",
  customPrefix = null
) {
  let docPrefix = customPrefix;
  if (!docPrefix) {
    const settings = await tx.tenantSetting.findUnique({
      where: { tenantId },
      select: { contractNumberPrefix: true }
    });
    docPrefix = settings?.contractNumberPrefix || "SEA";
  }
  const safeDocPrefix =
    String(docPrefix)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || "SEA";

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = String(tenantCode || "KNT")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);

  const count = await tx.generatedContract.count({ where: { tenantId } });
  let seq = count + 1;
  while (true) {
    const candidate = `${safeDocPrefix}/${prefix}/${yyyy}/${mm}/${String(seq).padStart(4, "0")}`;
    const exists = await tx.generatedContract.findUnique({
      where: { tenantId_contractNumber: { tenantId, contractNumber: candidate } },
      select: { id: true }
    });
    if (!exists) return candidate;
    seq += 1;
  }
}

/**
 * Render resolved HTML contract text into a clean multi-page PDF buffer via PDFKit.
 */
export function renderContractHtmlToPdfBuffer(
  resolvedHtml,
  { tenantName, contractNumber, paperSize = "A4", primaryColor = "#0F4C81" } = {}
) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: paperSize === "LETTER" ? "LETTER" : "A4",
      margin: 48
    });

    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Top branding banner
    doc.rect(48, 36, doc.page.width - 96, 4).fill(primaryColor);
    doc.moveDown(0.5);
    doc.fontSize(9).fillColor("#64748B").text(`${tenantName || "Crewing Agency"} • ${contractNumber || ""}`, {
      align: "right"
    });
    doc.moveDown(0.6);

    // Tokenize simple HTML blocks sequentially
    const blockRegex = /<(h1|h2|h3|p|li|hr)[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;
    let matchedAny = false;

    for (const match of resolvedHtml.matchAll(blockRegex)) {
      matchedAny = true;
      const fullTag = match[0].toLowerCase();
      if (fullTag.startsWith("<hr")) {
        doc
          .moveDown(0.3)
          .moveTo(48, doc.y)
          .lineTo(doc.page.width - 48, doc.y)
          .strokeColor("#CBD5E1")
          .lineWidth(0.8)
          .stroke()
          .moveDown(0.4);
        continue;
      }

      const tag = match[1].toLowerCase();
      const rawInner = match[2] || "";
      const plain = decodeHtmlEntities(rawInner.replace(/<[^>]+>/g, " "))
        .replace(/[ \t]+/g, " ")
        .trim();

      if (!plain) {
        doc.moveDown(0.4);
        continue;
      }

      if (tag === "h1") {
        doc.font("Helvetica-Bold").fontSize(14).fillColor("#0F172A").text(plain, { align: "center" });
        doc.moveDown(0.5);
      } else if (tag === "h2" || tag === "h3") {
        doc.moveDown(0.3);
        doc.font("Helvetica-Bold").fontSize(11).fillColor(primaryColor).text(plain);
        doc.moveDown(0.2);
      } else if (tag === "li") {
        doc.font("Helvetica").fontSize(10).fillColor("#1E293B").text(`• ${plain}`, { indent: 12 });
      } else {
        doc.font("Helvetica").fontSize(10).fillColor("#1E293B").text(plain, { lineGap: 2 });
        doc.moveDown(0.25);
      }
    }

    if (!matchedAny) {
      const plainFallback = decodeHtmlEntities(resolvedHtml.replace(/<[^>]+>/g, "\n")).trim();
      doc.font("Helvetica").fontSize(10).fillColor("#1E293B").text(plainFallback);
    }

    doc.end();
  });
}

