"use client";
// BillSheet — the Assembly-style bill (main bill + counterfoil), shared by
// the single-bill page (/bill/[id]) and the batch print page (/bill/print).
// BOP stays "—" until zonal councils receive the BOP collection mandate.
export type BillData = {
  tenantId: string;
  councilName: string;
  customer: {
    id: string; name: string; businessName: string;
    telephone: string; electoralArea: string; streetName: string;
  };
  bill: {
    structureRate: number; bop: number | null; basicRate: number; rent: number;
    arrears: number; payment: number; totalDue: number; status: string;
    description: string;
  };
  printedOn: string;
  labels?: { mainFee?: string | null; extraFee?: string | null };
  brand?: {
    logoDataUrl: string | null;
    heading: string | null;
    footer: string | null;
    title?: string | null;
    legal1?: string | null;
    legal2?: string | null;
    stamp?: string | null;
    fallbackName?: string | null;
  } | null;
};

const GHS = (n: number) => n.toFixed(2);

function formatDate(iso: string): string {
  const d = new Date(iso);
  const day = d.getDate();
  const suffix = day % 10 === 1 && day !== 11 ? "ST" : day % 10 === 2 && day !== 12 ? "ND" : day % 10 === 3 && day !== 13 ? "RD" : "TH";
  const month = d.toLocaleString("en-GB", { month: "long" }).toUpperCase();
  return `${day}${suffix} ${month}, ${d.getFullYear()}`;
}


// Orientation: @page A5 portrait (default) or landscape; the sheet itself is horizontal.
export default function BillSheet({ data, directorName, orientation = "portrait" }: { data: BillData; directorName?: string; orientation?: "portrait" | "landscape" }) {
  const { customer, bill } = data;
  const printed = formatDate(data.printedOn);
  const brand = data.brand ?? null;
  const hasLogo = Boolean(brand?.logoDataUrl);
  const logoSrc = brand?.logoDataUrl || "";
  const initials = (data.councilName || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 3).toUpperCase();
  const headingLine = brand?.heading?.trim()
    ? brand.heading.trim().toUpperCase()
    : brand?.fallbackName?.trim()
      ? brand.fallbackName.trim().toUpperCase()
      : data.councilName.toUpperCase();
  const payLine = brand?.footer?.trim() ? brand.footer.trim().toUpperCase() : "PLEASE PAY THIS BILL BY THE DUE DATE";
  return (
    <div className="bill-sheet">
      <style>{`
        .bill-sheet { display: flex; gap: 10px; max-width: 820px; margin: 0 auto 14px; background: #fff; padding: 10px; border: 1px solid #333; font-family: Arial, Helvetica, sans-serif; color: #000; }
        .bill-main { flex: 1 1 68%; border: 1px solid #444; padding: 10px 12px; position: relative; overflow: hidden; }
        .bill-watermark { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 0; }
        .bill-watermark img { width: 72%; max-width: 330px; opacity: 0.07; }
        .bill-main > div:not(.bill-watermark), .bill-main > table { position: relative; z-index: 1; }
        .bill-stub { flex: 1 1 30%; border: 1px solid #444; padding: 10px; display: flex; flex-direction: column; }
        .bill-head { display: flex; align-items: center; gap: 8px; }
        .bill-head .logo { width: 44px; height: 44px; object-fit: contain; }
        .bill-head .htxt { flex: 1; text-align: center; font-weight: bold; font-size: 11px; line-height: 1.5; }
        .bill-head .htxt .sub { font-weight: normal; font-size: 8.5px; }
        .bill-cust { border-top: 1px solid #444; border-bottom: 1px solid #444; margin-top: 8px; padding: 6px 0; font-size: 10.5px; font-weight: bold; }
        .bill-cust small { font-weight: normal; }
        .bill-arealine { border-bottom: 1px solid #444; padding: 5px 0; font-size: 11px; font-weight: bold; }
        .bill-desc { display: flex; justify-content: space-between; padding: 5px 0; font-size: 11px; border-bottom: 1px solid #444; }
        table.bill-rates { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 2px; }
        table.bill-rates th, table.bill-rates td { padding: 6px 4px; }
        table.bill-rates th { font-weight: bold; text-align: left; border-bottom: 1px solid #444; }
        table.bill-rates td { border-bottom: 1px solid #ddd; }
        .bill-legal { margin-top: 10px; font-size: 10.5px; line-height: 1.55; }
        .bill-legal p { margin: 0 0 8px; }
        .bill-printed { text-align: right; font-style: italic; font-size: 10px; margin-top: 8px; }
        .bill-signature { display: flex; justify-content: space-between; gap: 40px; margin-top: 22px; padding: 0 6px; }
        .sig-line { flex: 1 1 55%; text-align: center; }
        .sig-stamp { flex: 1 1 40%; text-align: center; }
        .sig-name { font-family: "Segoe Script", "Brush Script MT", "Lucida Handwriting", cursive; font-size: 16px; display: block; min-height: 22px; margin-bottom: 2px; }
        .sig-rule { border-top: 1px solid #444; }
        .sig-cap { font-size: 9.5px; font-weight: bold; margin-top: 3px; letter-spacing: 0.3px; }
        .stub-rate { border: 1px solid #444; padding: 4px 6px; font-size: 10px; font-weight: bold; margin-top: 5px; }
        .stub-box { border: 1px solid #444; padding: 4px 6px; font-size: 10px; min-height: 30px; margin-top: 5px; }
        .stub-contact { text-align: center; font-size: 9px; font-weight: bold; margin-top: 5px; line-height: 1.5; }
        .stub-sign { text-align: center; font-size: 22px; margin-top: 18px; }
        .stub-logos { text-align: center; font-size: 9px; color: #555; }
        @media print {
          @page { size: A5 ${orientation}; margin: 8mm; }
          .bill-sheet { max-width: none; border: none; }
          .bill-watermark img { opacity: 0.07; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* ============ MAIN BILL ============ */}
      <div className="bill-main">
        {/* WATERMARK: institution logo behind all content (only when one is set) */}
        <div className="bill-watermark" aria-hidden="true">
          {hasLogo && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={logoSrc} alt="" />
          )}
        </div>
        <div className="bill-head">
          {hasLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={logoSrc} alt="Institution logo" className="logo" />
          ) : (
            <div className="logo" style={{ display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, color: "#1c3f6e", background: "#eef2f7", fontSize: 20 }}>
              {initials}
            </div>
          )}
          <div className="htxt">
            {headingLine}
            <br />
            <span className="sub">{brand?.title?.trim() ? brand.title.trim().toUpperCase() : "OFFICIAL BILL"}</span>
            <br />
            <span className="sub">{payLine}</span>
          </div>
        </div>

        <div className="bill-cust">
          {customer.name.toUpperCase()} — {customer.businessName.toUpperCase()}
          {"  "}<small>Tel No:</small> {customer.telephone}
          {"  "}<small>Customer ID:</small> {customer.id}
        </div>

        <div className="bill-arealine">{customer.electoralArea.toUpperCase()} -&nbsp;</div>

        <div className="bill-desc">
          <span>{customer.electoralArea} — {customer.businessName || customer.name}</span>
          <span>{bill.description}</span>
        </div>

        <table className="bill-rates">
          <thead>
            <tr>
              <th>{data.labels?.mainFee || "Fee"}</th>
              <th>{data.labels?.extraFee || "Extra"}</th>
              <th>Rent</th>
              <th>Base</th>
              <th>Arrears</th>
              <th>Payment</th>
              <th>Amount<br />Due</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{GHS(bill.structureRate)} GHS</td>
              <td>{bill.bop != null ? `${GHS(bill.bop)} GHS` : "—"}</td>
              <td>{bill.rent} GHS</td>
              <td>{GHS(bill.basicRate)} GHS</td>
              <td>{GHS(bill.arrears)} GHS</td>
              <td>{GHS(bill.payment)} GHS</td>
              <td>{GHS(bill.totalDue)}<br />GHS</td>
            </tr>
          </tbody>
        </table>

        <div className="bill-legal">
          <p>
            {brand?.legal1?.trim() ? brand.legal1 : (
              <>
                THIS BILL IS ISSUED UNDER THE AUTHORITY OF {data.councilName.toUpperCase()}. PLEASE PAY
                PROMPTLY. IN THE EVENT OF FAILURE TO COMPLY, THE CUSTOMER SHALL BE LIABLE for the
                recovery of the outstanding amount plus interest.
              </>
            )}
          </p>
          <p>
            {brand?.legal2?.trim() ? brand.legal2 : (
              <>
                NB: Payment can be made at {data.councilName}&apos;s office, through its authorised
                officers, or by any payment method the office announces. Always collect an official
                receipt for any amount paid and do not make any payment without this bill.
              </>
            )}
          </p>
        </div>

        <div className="bill-printed">Printed on: {printed}</div>

        {/* SIGNATORY BLOCK */}
        <div className="bill-signature">
          <div className="sig-line">
            <span className="sig-name">{directorName?.trim() ? directorName : "\u00A0"}</span>
            <div className="sig-rule" />
            <div className="sig-cap">DIRECTOR (Name &amp; Signature)</div>
          </div>
          <div className="sig-stamp">
            <div className="sig-rule" />
            <div className="sig-cap">{brand?.stamp?.trim() ? brand.stamp.trim().toUpperCase() : "AUTHORISED STAMP"}</div>
          </div>
        </div>
      </div>

      {/* ============ COUNTERFOIL ============ */}
      <div className="bill-stub">
        <div className="stub-logos" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {hasLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={logoSrc} alt="Institution logo" style={{ width: 40, height: 40, objectFit: "contain" }} />
          ) : (
            <div style={{ width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, color: "#1c3f6e", background: "#eef2f7", fontSize: 13, border: "1px solid #444" }}>
              {initials}
            </div>
          )}
        </div>
        <div className="stub-contact">
          {headingLine}<br />
          OFFICIAL BILL<br /><br />
          <b>{customer.name.toUpperCase()} — {customer.businessName.toUpperCase()}</b><br />
          TEL NO: {customer.telephone}<br />
          CUSTOMER ID: {customer.id}
        </div>
        <div className="stub-rate">STRUCTURE RATE: {GHS(bill.structureRate)} GHS</div>
        <div className="stub-rate">BOP: {bill.bop != null ? `${GHS(bill.bop)} GHS` : "— (NOT COLLECTED)"}</div>
        <div className="stub-rate">BASIC RATE: {GHS(bill.basicRate)} GHS</div>
        <div className="stub-rate">ARREARS: {GHS(bill.arrears)} GHS</div>
        <div className="stub-rate">RENT: {bill.rent} GHS</div>
        <div className="stub-rate">PAYMENT: {GHS(bill.payment)} GHS</div>
        <div className="stub-rate">TOTAL DUE: {GHS(bill.totalDue)} GHS</div>
        <div className="stub-box">Received by:</div>
        <div className="stub-box">Date:</div>
        <div className="stub-box">Delivered by:</div>
        <div className="stub-box">Date:</div>
        <div className="stub-sign">✗</div>
        <div style={{ textAlign: "right", fontStyle: "italic", fontSize: 10, marginTop: "auto" }}>
          Printed on: {printed}
        </div>
      </div>
    </div>
  );
}