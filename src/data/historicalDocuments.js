// Historique des devis et factures émis avant URBEX (repris des PDF de l'association).
// Les statuts sont déduits des documents : à vérifier et corriger dans l'application si besoin.

const line = (description, unitPrice, extra = {}) => ({
  type: 'ARTICLE', description, quantity: 1, unit: 'forfait', unitPrice, discountPct: 0, ...extra
});

const pricing = (lines, { deposit = 0, discount = null } = {}) => ({
  lines: lines.map((l, i) => ({ id: `h${i}`, ...l })),
  discount: discount || { mode: 'percent', value: 0 },
  taxRate: 0,
  deposit
});

export const HISTORY_PORTFOLIOS = [
  { name: 'Audiovisuel & tournages', color: 'purple', description: 'Productions, tournages et clips' },
  { name: 'Collectivités & institutions', color: 'blue', description: 'Mairie, maisons de quartier, institutions' },
  { name: 'Associations partenaires', color: 'green', description: 'Associations et structures locales' }
];

const AV = 'Audiovisuel & tournages';
const COLL = 'Collectivités & institutions';
const ASSO = 'Associations partenaires';

export const HISTORY_CLIENTS = {
  mdq: { name: 'Maison de Quartier de Corbeil-Essonnes', type: 'COLLECTIVITE', portfolio: COLL, address: '1 rue de La Nacelle\n91100 Corbeil-Essonnes', contact: { name: 'M. SALL Babacar', email: 'babacar.sall@mairie-corbeil-essonnes.fr', phone: '06 12 38 08 31' } },
  mairie: { name: 'Mairie de Corbeil-Essonnes', type: 'COLLECTIVITE', portfolio: COLL, address: '2 place Galignani\n91100 Corbeil-Essonnes' },
  aivime: { name: 'Association AIVIME', type: 'ASSOCIATION', portfolio: ASSO, address: 'La Nacelle\n91100 Corbeil-Essonnes', contact: { name: 'Mme Mariane MAYULU', email: 'aivimecontact@gmail.com', phone: '07 49 61 09 98' } },
  talent: { name: 'Corbeil-Essonnes a du talent', type: 'COLLECTIVITE', portfolio: COLL, address: '15 rue de la Poudrerie\n91100 Corbeil-Essonnes', contact: { name: 'M. GAUDRY Philippe (mandataire financier)' } },
  memento: { name: 'Memento Productions', type: 'PRODUCTION', portfolio: AV, address: '9 cité Paradis\n75010 Paris', contact: { name: 'Elie QUERLEUX' } },
  barone: { name: 'La Barone Productions', type: 'PRODUCTION', portfolio: AV, address: '10 rue Constantinople\n75008 Paris', contact: { name: 'Mme LERAY Léa', email: 'klone.set@gmail.com', phone: '07 82 63 47 26' } },
  actionEnfance: { name: 'Action Enfance fait son Cinéma', type: 'PRODUCTION', portfolio: AV, address: '28 rue de Lisbonne\n75008 Paris', contact: { name: 'M. SEYROLES Victor (assistant de production)' } },
  andSoOn: { name: 'And So On Media', type: 'PRODUCTION', portfolio: AV, address: '118 avenue du Belvédère\n93310 Le Pré Saint-Gervais', contact: { name: 'M. DUBOIS Marc' } },
  kairos: { name: 'Kairos Production', type: 'PRODUCTION', portfolio: AV, address: '38 rue de Servan\n75011 Paris', contact: { name: 'Mme HARLEY Marie' } },
  historika: { name: 'Historika Production', type: 'PRODUCTION', portfolio: AV, address: '1 rue Galvani\n75017 Paris' },
  quad: { name: 'QUAD + TEN – Baron Noir S4', type: 'PRODUCTION', portfolio: AV, address: '31-33 rue Madame de Sanzillon\n92110 Clichy', contact: { name: 'M. JORGE Victor' } },
  kiely: { name: 'Hannah KIELY (clip musical)', type: 'PRODUCTION', portfolio: AV, contact: { name: 'Mme KIELY Hannah' } },
  beliers: { name: 'Les Films du Bélier', type: 'PRODUCTION', portfolio: AV, address: '65 rue du Faubourg du Temple\n75010 Paris', contact: { name: 'M. KOUASSI Armel' } }
};

const bus = line;
const NIGHT = 'Mise à disposition d’un autobus avec chauffeur – Conduite de nuit sur Paris, avec préparation de sortie et activités';
const TOUSSAINT_24 = 'VAC TOUSSAINT – 24 OCTOBRE 2025 – BowlinGirls';
const TOUSSAINT_31 = 'VAC TOUSSAINT – 31 OCTOBRE 25 – Soirée Halloween';
const AIVIME_FUEL = 'Carburant véhicule (280 litres capacitaires)';
const AIVIME_FEES = 'Frais administratifs de dossiers de régularisation de structure';
const RUMEUR = 'Tournage « La Rumeur » – location d’un autobus avec chauffeur';
const RUMEUR_LINE = 'Location autobus avec chauffeur – journée de tournage le 17 avril 2026';
const LOCATION = 'Location d’un autobus avec chauffeur';

export const HISTORY_DOCUMENTS = [
  // 2025 – Maison de quartier
  { type: 'QUOTE', number: '2507001', client: 'mdq', date: '2025-07-28', status: 'REEDITED', title: 'Paris by RétroBus Essonne de Nuit', pricing: pricing([bus(NIGHT, 3000)]) },
  { type: 'QUOTE', number: '2507002', client: 'mdq', date: '2025-07-28', status: 'REEDITED', title: 'Paris by RétroBus Essonne de Nuit', pricing: pricing([bus(NIGHT, 2500)]) },
  { type: 'QUOTE', number: '2507003', client: 'mdq', date: '2025-07-28', status: 'REEDITED', title: 'Paris by RétroBus Essonne', pricing: pricing([bus(NIGHT, 2100)]) },
  { type: 'QUOTE', number: '2507004', client: 'mdq', date: '2025-07-28', status: 'SENT', title: 'Paris by RétroBus Essonne de Nuit', pricing: pricing([bus('Mise à disposition d’un autobus avec chauffeur – Conduite nocturne sur Paris, avec préparation d’une sortie avec activité.', 3300)]) },

  // 2025 – Mairie, vacances de la Toussaint
  { type: 'QUOTE', number: '2509002', client: 'mairie', date: '2025-09-22', status: 'REEDITED', title: 'Prestation d’activités', pricing: pricing([bus(TOUSSAINT_24, 600), bus('VAC TOUSSAINT – 30 OCTOBRE 25 – UNESCO', 600), bus(TOUSSAINT_31, 600)]) },
  { type: 'QUOTE', number: '2509004', client: 'mairie', date: '2025-09-24', status: 'ACCEPTED', title: 'Prestation d’activités', pricing: pricing([bus(TOUSSAINT_24, 600), bus(TOUSSAINT_31, 600)]) },
  { type: 'INVOICE', number: '2510001', client: 'mairie', date: '2025-10-09', status: 'PAID', title: 'Prestation d’activités', sourceQuote: '2509004', notes: 'Facture éditée sur bon de commande AN250435.', pricing: pricing([bus(TOUSSAINT_24, 600), bus(TOUSSAINT_31, 600)]) },

  // 2025 – Memento Productions
  { type: 'QUOTE', number: '2509001', client: 'memento', date: '2025-09-04', status: 'SENT', title: 'Location autobus avec chauffeur', pricing: pricing([bus('Location autobus avec chauffeur de nuit', 1800)], { deposit: 720 }) },

  // 2025 – AIVIME
  { type: 'QUOTE', number: '2510001', client: 'aivime', date: '2025-10-30', status: 'REEDITED', title: 'AIVIME : trajets multi-évènements', pricing: pricing([bus(AIVIME_FUEL, 450), bus('Assurances véhicule – 4 jours', 460), bus(AIVIME_FEES, 515)]) },
  { type: 'QUOTE', number: '2510002', client: 'aivime', date: '2025-10-31', status: 'ACCEPTED', title: 'AIVIME : trajets multi-évènements', pricing: pricing([bus(AIVIME_FUEL, 450), bus('Assurances véhicule – 3 jours', 345.5), bus(AIVIME_FEES, 515)]) },
  { type: 'INVOICE', number: '2511001', client: 'aivime', date: '2025-11-08', status: 'PAID', title: 'Acompte 1 sur devis 2510002', sourceQuote: '2510002', pricing: pricing([bus('ACOMPTE SUR DEVIS 2510002 (1 310,50 €)', 655.25)]) },
  { type: 'INVOICE', number: '2511002', client: 'aivime', date: '2025-11-08', status: 'PAID', title: 'Acompte 2 sur devis 2510002', sourceQuote: '2510002', pricing: pricing([bus('ACOMPTE 2 SUR DEVIS 2510002 (1 310,50 €) – décembre 2025', 655.25)]) },
  { type: 'INVOICE', number: '2511003', client: 'aivime', date: '2025-11-08', status: 'SENT', title: 'Sorties pour AIVIME – sorties de novembre', notes: 'Annule et remplace la facture précédente.', pricing: pricing([bus('Carburant du véhicule – capacité de 280 litres', 450), bus('Assurances véhicule', 345.5)]) },

  // 2025 – Mairie, encadrement social MDQ
  { type: 'QUOTE', number: '2511001', client: 'mairie', date: '2025-11-08', status: 'ACCEPTED', title: 'Animation et encadrement d’activités ludiques et culturelles', pricing: pricing([bus('Encadrement des événements par des animateurs qualifiés', 1000), bus('Matériel ludique (jeux, ateliers manuels, supports pédagogiques)', 1100), bus('Goûter et collation', 400), bus('Communication & supports', 300), bus('Transport par minibus ou navette', 500), bus('Animation spéciale (spectacle, intervenant extérieur et animation festive)', 700)]) },
  { type: 'QUOTE', number: '2511002', client: 'mairie', date: '2025-11-08', status: 'ACCEPTED', title: 'Accompagnement social global', notes: 'Le PDF d’origine affiche 300 € pour la dernière ligne mais un net de 4 100 € (somme des lignes : 3 900 €) ; la ligne est portée à 500 € pour retrouver le net facturé.', pricing: pricing([bus('Coordination sociale (chargé de projet, suivi bénéficiaire & réunions partenaires)', 1200), bus('Interventions individuelles (accompagnement socio-administratif, écoute, orientation)', 2000), bus('Matériel pédagogique, supports, impressions et outils numériques', 400), bus('Évaluations et reporting, suivi d’indicateurs, bilans, tableaux de bord', 500)]) },
  { type: 'INVOICE', number: '2511001-MDQ', client: 'mairie', date: '2025-11-14', status: 'CANCELLED', title: 'Animation et encadrement – activités pour tous les mercredis de décembre', sourceQuote: '2511001', notes: 'ENG numéro 250602. Annulée par l’avoir 2601003.', pricing: pricing([bus('FACTURE SUR DEVIS 2511001', 4000)]) },
  { type: 'INVOICE', number: '2511002-MDQ', client: 'mairie', date: '2025-11-14', status: 'CANCELLED', title: 'Accompagnement social global du 1er au 31 décembre 2025', sourceQuote: '2511002', notes: 'ENG numéro 250603. Annulée par l’avoir 2601004.', pricing: pricing([bus('FACTURE SUR DEVIS 2511002', 4100)]) },
  { type: 'INVOICE', number: '2601003', client: 'mairie', date: '2026-03-04', status: 'CANCELLED', title: 'AVOIR – Activités sociales MDQ', notes: 'Avoir sur la facture 2511001-MDQ du 14/11/2025.', pricing: pricing([bus('AVOIR sur facture 2511001-MDQ', -4000)]) },
  { type: 'INVOICE', number: '2601004', client: 'mairie', date: '2026-03-04', status: 'CANCELLED', title: 'AVOIR – Activités sociales MDQ', notes: 'Avoir sur la facture 2511002-MDQ du 14/11/2025.', pricing: pricing([bus('AVOIR sur facture 2511002-MDQ', -4100)]) },

  // 2025 – La Barone Productions
  { type: 'QUOTE', number: '2511003', client: 'barone', date: '2025-11-20', status: 'SENT', title: LOCATION, pricing: pricing([bus(LOCATION, 1200)], { deposit: 600 }) },

  // 2025 – Corbeil-Essonnes a du talent
  { type: 'INVOICE', number: '2512001', client: 'talent', date: '2025-12-23', status: 'PAID', title: 'Fourniture de repas', contact: { name: 'M. Kosseila BENETTOUMI' }, pricing: pricing([bus('PRESTATION DE SERVICE – FOURNITURE DE REPAS', 500)]) },
  { type: 'INVOICE', number: '2512002', client: 'talent', date: '2025-12-29', status: 'PAID', title: 'Fourniture de repas', pricing: pricing([bus('PRESTATION DE SERVICE – FOURNITURE DE REPAS', 500)]) },

  // 2026 – Action Enfance fait son Cinéma
  { type: 'QUOTE', number: '2601001', client: 'actionEnfance', date: '2026-02-13', status: 'REEDITED', title: 'Location pour un tournage', pricing: pricing([bus('Location d’autobus avec chauffeur – tarif pour une journée de tournage', 1350)], { discount: { mode: 'amount', value: 250 } }) },
  { type: 'QUOTE', number: '2601002', client: 'actionEnfance', date: '2026-02-15', status: 'ACCEPTED', title: 'Location autobus pour tournage', pricing: pricing([bus('Location autobus avec chauffeur – tarif pour une journée de tournage', 700)], { deposit: 350 }) },
  { type: 'INVOICE', number: '2602001', client: 'actionEnfance', date: '2026-02-25', status: 'PAID', title: LOCATION, sourceQuote: '2601002', pricing: pricing([bus('Location d’autobus avec chauffeur – acompte déjà versé : 50 % de la somme', 700)], { deposit: 350 }) },

  // 2026 – And So On Media (« La Rumeur »)
  { type: 'QUOTE', number: '2603001', client: 'andSoOn', date: '2026-03-17', status: 'REEDITED', title: LOCATION, pricing: pricing([bus('Location d’un autobus avec chauffeur – location pour une journée de tournage', 1500)], { deposit: 525 }) },
  { type: 'QUOTE', number: '2603002', client: 'andSoOn', date: '2026-03-19', status: 'REEDITED', title: RUMEUR, pricing: pricing([bus('Location autobus avec chauffeur – location pour une journée de tournage', 1500)], { deposit: 525 }) },
  { type: 'QUOTE', number: '2603003', client: 'andSoOn', date: '2026-03-25', status: 'ACCEPTED', title: RUMEUR, pricing: pricing([bus(RUMEUR_LINE, 1500)], { deposit: 600 }) },
  { type: 'INVOICE', number: '2604001', client: 'andSoOn', date: '2026-04-12', status: 'CANCELLED', paymentTerms: '7', title: RUMEUR, sourceQuote: '2603003', notes: 'Remplacée par la facture 2604002.', pricing: pricing([bus(RUMEUR_LINE, 1500)], { deposit: 600, discount: { mode: 'amount', value: 70 } }) },
  { type: 'INVOICE', number: '2604002', client: 'andSoOn', date: '2026-04-17', dueDate: '2026-04-24', status: 'PAID', paymentTerms: '7', title: RUMEUR, sourceQuote: '2603003', notes: 'Annule et remplace la facture 2604001.', pricing: pricing([bus(RUMEUR_LINE, 1500)], { deposit: 600 }) },

  // 2026 – Tournages à venir
  { type: 'QUOTE', number: '2605001', client: 'kairos', date: '2026-05-27', status: 'SENT', title: LOCATION, pricing: pricing([bus('Location d’autobus avec chauffeur – nocturne de tournage', 1500), bus('Majorations – nuit et week-end / jours fériés', 50, { quantity: 2 })], { deposit: 416, discount: { mode: 'percent', value: 35 } }) },
  { type: 'QUOTE', number: '2605002', client: 'historika', date: '2026-06-04', status: 'SENT', title: LOCATION, pricing: pricing([bus('Location d’autobus avec chauffeur – journée de tournage', 1500)], { deposit: 600 }) },
  { type: 'QUOTE', number: '2607001', client: 'quad', date: '2026-07-17', status: 'SENT', title: LOCATION, pricing: pricing([bus('Location d’autobus avec chauffeur – demi-journée de tournage mobile (nomade) le 11/08/26', 1450)], { deposit: 580 }) },
  { type: 'QUOTE', number: '2607002', client: 'beliers', date: '2026-07-21', status: 'SENT', title: `${LOCATION} – « Celles qui parlaient tout le temps »`, pricing: pricing([bus('Location d’autobus avec chauffeur – journée de tournage mobile (nomade) le 04/08/2026', 1500)], { deposit: 600 }) },
  // Plateforme URBEX
  { type: 'QUOTE', number: 'RBE-2611-001', client: 'kiely', date: '2026-11-20', status: 'SENT', title: 'Location autobus – clip musical du 13/12/2026', pricing: pricing([bus('Location d’autobus avec chauffeur – clip musical le 13/12/2026', 934.71)], { deposit: 280 }) },
  { type: 'QUOTE', number: 'RBE-2611-002', client: 'kiely', date: '2026-11-20', status: 'SENT', title: 'Location autobus – clip musical', pricing: pricing([bus('Location d’autobus avec chauffeur – clip musical', 200)], { deposit: 100 }) },
  { type: 'INVOICE', number: 'RBE-2611-001', client: 'kiely', date: '2026-11-25', status: 'SENT', title: 'Location autobus – clip musical', notes: 'Le PDF facture_2611001 porte le numéro RBE-2611-001 mais reprend le contenu du devis RBE-2611-002.', sourceQuote: 'RBE-2611-002', pricing: pricing([bus('Location d’autobus avec chauffeur – clip musical', 200)], { deposit: 100 }) }
];
