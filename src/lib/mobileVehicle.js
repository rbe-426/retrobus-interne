// Aides du carnet mobile véhicule : catégories, criticité, état opérationnel, photos, file hors-ligne.

export const ANOMALY_CATEGORIES = [
  'Mécanique / moteur', 'Pneumatique / ECAS', 'Freinage', 'Électrique / 24V', 'Carrosserie / vitrage',
  'Portes / marchepieds', 'Intérieur / sièges', 'Girouette / SAEIV', 'Sécurité / propreté', 'Autre'
];

export const SEVERITIES = {
  INFO: { label: 'Info / mineur (à surveiller)', short: 'Mineur', color: 'gray' },
  A_TRAITER: { label: 'À traiter prochainement (roulage possible)', short: 'À traiter', color: 'orange' },
  BLOQUANT: { label: 'Bloquant / sécurité (immobilisation)', short: 'Bloquant', color: 'red' }
};

export const ANOMALY_STATUSES = {
  OUVERTE: { label: 'Ouverte', color: 'red' },
  EN_COURS: { label: 'En cours / pièce commandée', color: 'orange' },
  RESOLUE: { label: 'Résolue', color: 'green' }
};

export const EVENT_TYPES = [
  'Plein carburant', 'AdBlue', 'Appoint huile / liquide', 'Lavage / nettoyage', 'Intervention atelier / maintenance',
  'Contrôle technique / vérification', 'Incident de circulation / accrochage léger', 'Autre'
];

export const ROLL_TYPES = ['Sortie association', 'Tournage', 'Convoyage', 'Entretien', 'Autre'];

export const CHECKLIST = [
  'Niveaux et voyants', 'Pneumatiques et freins', 'Éclairage et girouette', 'Extincteurs et issues de secours', 'Papiers à bord'
];

export const parseMeta = (raw) => {
  if (!raw) return {};
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

// Le rapport garde son texte dans `description` ; les champs structurés sont dans filesMeta.
export const normalizeReport = (r) => {
  const meta = parseMeta(r.filesMeta);
  const description = r.description || '';
  const kind = meta.kind || (description.startsWith('Anomalie:') ? 'ANOMALIE' : 'EVENEMENT');
  const category = meta.category || (kind === 'ANOMALIE' ? description.split(': ')[1] || '' : '');
  const title = meta.title || (kind === 'ANOMALIE' ? `Anomalie: ${category || 'Autre'}` : (description.split(': ')[0] || 'Événement'));
  const legacyNote = description.includes(': ') ? description.split(': ').slice(kind === 'ANOMALIE' ? 2 : 1).join(': ') : (kind === 'ANOMALIE' ? '' : description);
  return {
    id: r.id,
    kind,
    type: title,
    category,
    severity: meta.severity || (kind === 'ANOMALIE' ? 'A_TRAITER' : ''),
    status: meta.status || (kind === 'ANOMALIE' ? 'OUVERTE' : ''),
    location: meta.location || '',
    photos: Array.isArray(meta.photos) ? meta.photos : [],
    history: Array.isArray(meta.history) ? meta.history : [],
    date: r.createdAt || r.date || new Date().toISOString(),
    note: meta.note ?? legacyNote,
    createdBy: meta.by || r.createdBy || r.author || '—',
    pending: Boolean(r.pending)
  };
};

// État opérationnel déduit des anomalies encore ouvertes.
export const operationalState = (events) => {
  const open = events.filter((e) => e.kind === 'ANOMALIE' && e.status !== 'RESOLUE');
  if (open.some((e) => e.severity === 'BLOQUANT')) return { label: 'Immobilisé', color: 'red', count: open.length };
  if (open.some((e) => e.severity === 'A_TRAITER')) return { label: 'Sous réserve', color: 'orange', count: open.length };
  return { label: 'OK pour rouler', color: 'green', count: open.length };
};

// Le détail du pointage (km, lieu...) est stocké en JSON dans `note`.
export const parseUsage = (u) => {
  const meta = parseMeta(u.note);
  const raw = typeof meta.rawNote === 'string' ? meta.rawNote : (u.note && !Object.keys(meta).length ? u.note : '');
  const kmFromNote = raw.match(/Km:\s*(\d+)/i)?.[1];
  const km = Number(meta.extra?.km ?? kmFromNote);
  return { text: raw, km: Number.isFinite(km) && km > 0 ? km : null, extra: meta.extra || {} };
};

// Photo réduite côté téléphone (≈ 1280 px, JPEG) pour rester léger.
export const compressImage = (file, maxSide = 1280, quality = 0.7) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(new Error('Lecture de la photo impossible'));
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => reject(new Error('Photo illisible'));
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// --- File d'attente hors-ligne ----------------------------------------------
const queueKey = (parc) => `rbe_mobile_queue_${parc}`;

export const loadQueue = (parc) => {
  try { return JSON.parse(localStorage.getItem(queueKey(parc)) || '[]'); } catch { return []; }
};

export const saveQueue = (parc, items) => {
  if (items.length) localStorage.setItem(queueKey(parc), JSON.stringify(items));
  else localStorage.removeItem(queueKey(parc));
};

export const isNetworkError = (error) => !navigator.onLine || error instanceof TypeError;
