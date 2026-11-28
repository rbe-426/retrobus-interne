// Statuts des devis et factures : mêmes libellés que la liste d'origine (Invoicing), avec les couleurs de la trilogie.
export const QUOTE_STATUSES = {
  DRAFT: { label: 'Brouillon', color: 'gray' },
  SENT: { label: 'Envoyé', color: 'blue' },
  REJECTED: { label: 'Refusé', color: 'red' },
  REFUSED: { label: 'Refusé', color: 'red' },
  RENEGOTIATED: { label: 'Renégocié', color: 'orange' },
  ABANDONED: { label: 'Abandonné', color: 'gray' },
  ACCEPTED: { label: 'Accepté', color: 'green' },
  DEPOSIT_PAID: { label: 'Acompte payé', color: 'yellow' },
  REEDITED: { label: 'Réédité', color: 'orange' }
};

export const INVOICE_STATUSES = {
  DRAFT: { label: 'Brouillon', color: 'gray' },
  SENT: { label: 'Envoyé', color: 'blue' },
  ACCEPTED: { label: 'Accepté', color: 'cyan' },
  PENDING_PAYMENT: { label: 'En attente', color: 'orange' },
  DEPOSIT_PAID: { label: 'Acompte payé', color: 'yellow' },
  PAID: { label: 'Payé', color: 'green' },
  ABANDONED: { label: 'Abandonné', color: 'gray' }
};

// Suivi proposé dans les menus, dans l'ordre d'origine
export const FOLLOW_UP = {
  QUOTE: ['SENT', 'REJECTED', 'RENEGOTIATED', 'ABANDONED', 'ACCEPTED', 'DEPOSIT_PAID'],
  INVOICE: ['SENT', 'PENDING_PAYMENT', 'DEPOSIT_PAID', 'PAID']
};

export const getDocStatus = (doc) => (doc?.type === 'INVOICE' ? doc.invoiceStatus : doc?.quoteStatus) || 'DRAFT';

export const getStatusMeta = (doc) => {
  const table = doc?.type === 'INVOICE' ? INVOICE_STATUSES : QUOTE_STATUSES;
  const code = getDocStatus(doc);
  return table[code] || { label: code, color: 'gray' };
};
