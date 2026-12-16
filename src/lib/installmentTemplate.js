import { escapeHtml, formatEUR, renderQuoteHeader } from './quoteTemplate.js';
export { monthlyInstallments, normalizeInstallmentPlan, installmentCents } from '../../api/src/lib/installmentPlan.js';

const dateLabel = value => String(value || '').split('-').reverse().join('/');

export function renderInstallmentPlan(plan) {
  const text = value => escapeHtml(value || '').replace(/\{/g, '&#123;');
  const rows = Array.isArray(plan.installments) ? plan.installments : [];
  return `<style>
    .installment-sheet{--section-gap:10px;--box-padding:10px;--row-padding:5px;max-width:190mm;box-sizing:border-box;margin:auto;background:white;padding:16px;color:#1e293b;font:12px Arial,sans-serif;line-height:1.35;overflow-wrap:anywhere}
    .installment-sheet.compact{--section-gap:7px;--box-padding:7px;--row-padding:3px}
    .installment-sheet table{width:100%;border-collapse:collapse}
    .installment-sheet .parties{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin:var(--section-gap) 0}
    .installment-sheet .box{padding:var(--box-padding);border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc}
    .installment-sheet .creditor{background:#0f172a;color:white}
    .installment-sheet .label{font-size:10px;letter-spacing:.08em;text-transform:uppercase}
    .installment-sheet h1{font-size:18px;color:#be003c;margin:0}
    .installment-sheet h2{font-size:13px;margin:0 0 3px}
    .installment-sheet .title{padding:var(--box-padding) 10px;background:#fff1f2;border-left:4px solid #f43f5e;border-radius:8px;margin-bottom:var(--section-gap)}
    .installment-sheet p{margin:var(--section-gap) 0}
    .installment-sheet .multiline{white-space:pre-wrap}
    .installment-sheet .schedule{margin-bottom:var(--section-gap)}
    .installment-sheet .schedule th,.installment-sheet .schedule td{padding:var(--row-padding) 8px;border-bottom:1px solid #e2e8f0;text-align:left}
    .installment-sheet .schedule th{background:#f8fafc;font-size:10px;text-transform:uppercase}
    .installment-sheet .schedule td:last-child,.installment-sheet .schedule th:last-child{text-align:right}
    .installment-sheet .conditions{background:#fffbeb;border:1px solid #fde68a;color:#78350f;padding:var(--box-padding);border-radius:8px;margin-top:var(--section-gap)}
    .installment-sheet .signature{min-height:80px;box-sizing:border-box}
    .installment-sheet footer{text-align:center;border-top:1px solid #f1f5f9;padding-top:6px;color:#64748b;font-size:10px}
    .installment-sheet .parties,.installment-sheet .title,.installment-sheet tr{break-inside:avoid}
    .installment-sheet h2{break-after:avoid}
    @media print{.installment-sheet{padding:0}.installment-sheet thead{display:table-header-group}}
  </style><article class="installment-sheet${rows.length >= 10 ? ' compact' : ''}">
    ${renderQuoteHeader()}
    <div class="parties">
      <section class="box"><div class="label">Débiteur — doit payer</div><h2>${text(plan.debtor)}</h2><div class="multiline">${text(plan.debtorDetails)}</div></section>
      <section class="box creditor"><div class="label">Créancier — reçoit les paiements</div><h2>${text(plan.creditor)}</h2><div class="multiline">${text(plan.creditorDetails)}</div></section>
    </div>
    <section class="title"><h1>Échéancier de règlement</h1>N° ${text(plan.reference)} · Date : ${text(dateLabel(plan.date))}<div class="multiline">${text(plan.purpose)}</div></section>
    <p>Proposition de règlement de la somme due par le débiteur au créancier, soumise à l'accord des deux parties.</p>
    <p><strong>Somme due : ${formatEUR(plan.totalAmount)}</strong> · ${rows.length} échéance(s)</p>
    <table class="schedule"><thead><tr><th>Échéance</th><th>Date de règlement</th><th>Montant</th></tr></thead><tbody>
      ${rows.map((row, index) => `<tr><td>${index + 1} / ${rows.length}</td><td>${text(dateLabel(row.date))}</td><td>${formatEUR(row.amount)}</td></tr>`).join('')}
    </tbody></table>
    <section class="box"><h2>Modalités de paiement</h2><div class="multiline">${text(plan.payment)}</div></section>
    ${plan.conditions?.trim() ? `<section class="conditions"><h2>Conditions particulières</h2><div class="multiline">${text(plan.conditions)}</div></section>` : ''}
    <div class="parties">
      <section class="box signature"><h2>Pour le débiteur</h2>${text(plan.debtor)}<br>Bon pour accord · Date et signature</section>
      <section class="box signature"><h2>Pour le créancier</h2>${text(plan.creditor)}<br>Bon pour accord · Date et signature</section>
    </div>
    <footer>Échéancier de règlement · RétroBus Essonne<br>Ce document ne constitue pas un justificatif de paiement.</footer>
  </article>`;
}

export function nextPlannedInstallment(operation) {
  const plan = operation.paymentPlan;
  if (!plan) return null;
  const paid = Math.round((Number(operation.totalAmount) - Number(operation.remainingTotalAmount ?? operation.totalAmount)) * 100);
  let cumulative = 0;
  for (const row of plan.installments) {
    const cents = Math.round(Number(row.amount) * 100);
    cumulative += cents;
    if (cumulative > paid) return { date: row.date, amount: Math.min(cents, cumulative - paid) / 100 };
  }
  return null;
}
