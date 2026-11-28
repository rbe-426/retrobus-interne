// Statuts des devis et factures : source unique des libellés et couleurs.
export const QUOTE_STATUSES = {
  DRAFT: { label: 'Brouillon', color: 'gray' },
  SENT: { label: 'Envoyé', color: 'blue' },
  ACCEPTED: { label: '✓ Accepté', color: 'green' },
  REFUSED: { label: '✗ Refusé', color: 'red' },
  REEDITED: { label: 'Réédité', color: 'orange' },
  DEPOSIT_PAID: { label: 'Acompte payé', color: 'yellow' },
  ABANDONED: { label: 'Abandonné', color: 'gray' }
};

export const INVOICE_STATUSES = {
  DRAFT: { label: 'Brouillon', color: 'gray' },
  SENT: { label: 'Envoyé', color: 'blue' },
  ACCEPTED: { label: 'Accepté', color: 'cyan' },
  PENDING_PAYMENT: { label: 'En attente', color: 'orange' },
  PAID: { label: '✓ Payé', color: 'green' },
  DEPOSIT_PAID: { label: 'Acompte payé', color: 'yellow' },
  ABANDONED: { label: 'Abandonné', color: 'gray' }
};

export const getStatusMeta = (doc) => {
  const isInvoice = doc?.type === 'INVOICE';
  const code = (isInvoice ? doc.invoiceStatus : doc.quoteStatus) || 'DRAFT';
  const table = isInvoice ? INVOICE_STATUSES : QUOTE_STATUSES;
  return table[code] || { label: code, color: 'gray' };
};
