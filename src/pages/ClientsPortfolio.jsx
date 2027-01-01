import MyRBELayout from '../components/Layout/MyRBELayout';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Box, Container, Heading, Text, HStack, VStack, Button, Input, Select, Textarea, Badge, SimpleGrid, Card, CardBody, FormControl, FormLabel, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalFooter, ModalCloseButton, Menu, MenuButton, MenuList, MenuItem, MenuDivider, MenuOptionGroup, MenuItemOption, StatHelpText, Table, Thead, Tbody, Tr, Th, Td, IconButton, Stat, StatLabel, StatNumber, Spinner, Tag, TagLabel, useDisclosure, useToast, useColorModeValue, InputGroup, InputLeftElement, Divider, Tooltip } from '@chakra-ui/react';
import { FiPlus, FiSearch, FiTrash2, FiDownload, FiFileText, FiFolder, FiEdit2, FiArchive, FiMoreHorizontal, FiPrinter, FiBriefcase, FiUsers, FiLayers, FiChevronDown, FiActivity, FiAlertCircle } from 'react-icons/fi';
import { Link as RouterLink } from 'react-router-dom';
import { fetchWithCSRF } from '../lib/csrfClient.js';
import DevisWizard from '../components/Finance/DevisWizard.jsx';
import { printHtml, renderTemplate, computeTotals, preloadDefaultLogo, DEFAULT_TEMPLATE } from '../lib/quoteTemplate.js';
import { HISTORY_PORTFOLIOS, HISTORY_CLIENTS, HISTORY_DOCUMENTS } from '../data/historicalDocuments.js';
import { getStatusMeta, getDocStatus, FOLLOW_UP, INVOICE_STATUSES, QUOTE_STATUSES } from '../lib/financeStatuses.js';

const TYPES = {
  ENTREPRISE: 'Entreprise', COLLECTIVITE: 'Collectivité', ASSOCIATION: 'Association',
  PARTICULIER: 'Particulier / Groupe indépendant', PRODUCTION: 'Production', AUTRE: 'Autre'
};
const STATUSES = { PROSPECT: 'Prospect', ACTIVE: 'Actif', INACTIVE: 'Inactif' };
const STATUS_COLORS = { PROSPECT: 'orange', ACTIVE: 'green', INACTIVE: 'gray' };
const PORTFOLIO_COLORS = ['blue', 'green', 'purple', 'orange', 'red', 'teal', 'pink', 'cyan'];

const NAV = [
  { id: 'overview', label: 'Synthèse', description: 'Vue d\'ensemble CRM', icon: FiActivity },
  { id: 'documents', label: 'Devis & factures', description: 'Tous les documents', icon: FiFileText },
  { id: 'clients', label: 'Clients', description: 'Fiches et suivi', icon: FiUsers },
  { id: 'portfolios', label: 'Portefeuilles', description: 'Regroupements de clients', icon: FiLayers }
];

const eur = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n || 0);
// Facture avec acompte : le montant affiché est le net restant à payer
const docAmount = (d) => {
  const total = Number(d.amount) || 0;
  if (d.type !== 'INVOICE') return total;
  try {
    const p = typeof d.pricingData === 'string' ? JSON.parse(d.pricingData) : d.pricingData;
    const dep = Math.min(Math.max(0, Number(p?.deposit) || 0), total);
    return dep > 0 ? Math.round((total - dep) * 100) / 100 : total;
  } catch { return total; }
};
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const normalizeKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const api = async (path, options = {}) => {
  const res = await fetchWithCSRF(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.details || `Erreur ${res.status}`);
  return data;
};

const emptyClient = () => ({
  name: '', company: '', type: 'ENTREPRISE', status: 'ACTIVE', portfolioId: '', email: '', phone: '',
  address: '', siret: '', vatNumber: '', paymentTerms: '', contacts: [], notes: ''
});

function ClientModal({ isOpen, onClose, client, portfolios, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(emptyClient());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) setForm(client ? { ...emptyClient(), ...client, portfolioId: client.portfolioId || '' } : emptyClient());
  }, [isOpen, client]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const setContact = (i, field, value) =>
    setForm((f) => ({ ...f, contacts: f.contacts.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)) }));

  const save = async () => {
    if (!form.name.trim()) return toast({ status: 'warning', title: 'Le nom est obligatoire' });
    setSaving(true);
    try {
      const saved = await api(client?.id ? `/api/finance/clients/${client.id}` : '/api/finance/clients', {
        method: client?.id ? 'PUT' : 'POST',
        body: JSON.stringify({ ...form, portfolioId: form.portfolioId || null })
      });
      toast({ status: 'success', title: client?.id ? 'Client mis à jour' : 'Client créé' });
      onSaved(saved);
      onClose();
    } catch (e) {
      toast({ status: 'error', title: 'Enregistrement impossible', description: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="3xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{client?.id ? 'Modifier le client' : 'Nouveau client'}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack align="stretch" spacing={4}>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
              <FormControl isRequired><FormLabel>Nom (ou interlocuteur principal)</FormLabel><Input value={form.name} onChange={set('name')} /></FormControl>
              <FormControl><FormLabel>Société / organisme</FormLabel><Input value={form.company || ''} onChange={set('company')} /></FormControl>
              <FormControl>
                <FormLabel>Type</FormLabel>
                <Select value={form.type} onChange={set('type')}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              </FormControl>
              <FormControl>
                <FormLabel>Statut</FormLabel>
                <Select value={form.status} onChange={set('status')}>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              </FormControl>
              <FormControl>
                <FormLabel>Portefeuille</FormLabel>
                <Select placeholder="Aucun" value={form.portfolioId} onChange={set('portfolioId')}>
                  {portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </FormControl>
              <FormControl>
                <FormLabel>Délai de paiement (jours)</FormLabel>
                <Select placeholder="Par défaut" value={form.paymentTerms || ''} onChange={set('paymentTerms')}>
                  {['0', '15', '30', '45', '60'].map((d) => <option key={d} value={d}>{d === '0' ? 'À réception' : `${d} jours`}</option>)}
                </Select>
              </FormControl>
              <FormControl><FormLabel>E-mail</FormLabel><Input type="email" value={form.email || ''} onChange={set('email')} /></FormControl>
              <FormControl><FormLabel>Téléphone</FormLabel><Input value={form.phone || ''} onChange={set('phone')} /></FormControl>
              <FormControl><FormLabel>SIRET</FormLabel><Input value={form.siret || ''} onChange={set('siret')} /></FormControl>
              <FormControl><FormLabel>N° de TVA</FormLabel><Input value={form.vatNumber || ''} onChange={set('vatNumber')} /></FormControl>
            </SimpleGrid>
            <FormControl><FormLabel>Adresse</FormLabel><Textarea rows={2} value={form.address || ''} onChange={set('address')} /></FormControl>

            <Divider />
            <HStack justify="space-between">
              <Heading size="sm">Contacts</Heading>
              <Button size="sm" leftIcon={<FiPlus />} onClick={() => setForm((f) => ({ ...f, contacts: [...f.contacts, { name: '', role: '', email: '', phone: '' }] }))}>
                Ajouter un contact
              </Button>
            </HStack>
            {form.contacts.map((c, i) => (
              <SimpleGrid key={i} columns={{ base: 1, md: 5 }} spacing={2} alignItems="center">
                <Input placeholder="Nom" value={c.name} onChange={(e) => setContact(i, 'name', e.target.value)} />
                <Input placeholder="Fonction" value={c.role} onChange={(e) => setContact(i, 'role', e.target.value)} />
                <Input placeholder="E-mail" value={c.email} onChange={(e) => setContact(i, 'email', e.target.value)} />
                <Input placeholder="Téléphone" value={c.phone} onChange={(e) => setContact(i, 'phone', e.target.value)} />
                <IconButton aria-label="Retirer" icon={<FiTrash2 />} variant="ghost" colorScheme="red" onClick={() => setForm((f) => ({ ...f, contacts: f.contacts.filter((_, idx) => idx !== i) }))} />
              </SimpleGrid>
            ))}
            <FormControl><FormLabel>Notes internes</FormLabel><Textarea rows={3} value={form.notes || ''} onChange={set('notes')} /></FormControl>
          </VStack>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={3} onClick={onClose}>Annuler</Button>
          <Button colorScheme="blue" onClick={save} isLoading={saving}>Enregistrer</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function PortfolioModal({ isOpen, onClose, portfolio, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', description: '', color: 'blue', ownerName: '' });

  useEffect(() => {
    if (isOpen) setForm({ name: '', description: '', color: 'blue', ownerName: '', ...(portfolio || {}) });
  }, [isOpen, portfolio]);

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const save = async () => {
    if (!form.name.trim()) return toast({ status: 'warning', title: 'Le nom est obligatoire' });
    try {
      const saved = await api(portfolio?.id ? `/api/finance/portfolios/${portfolio.id}` : '/api/finance/portfolios', {
        method: portfolio?.id ? 'PUT' : 'POST',
        body: JSON.stringify(form)
      });
      onSaved(saved);
      onClose();
    } catch (e) {
      toast({ status: 'error', title: 'Enregistrement impossible', description: e.message });
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{portfolio?.id ? 'Modifier le portefeuille' : 'Nouveau portefeuille'}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <VStack spacing={4}>
            <FormControl isRequired><FormLabel>Nom</FormLabel><Input value={form.name} onChange={set('name')} placeholder="Ex : Productions audiovisuelles" /></FormControl>
            <FormControl><FormLabel>Responsable</FormLabel><Input value={form.ownerName || ''} onChange={set('ownerName')} /></FormControl>
            <FormControl><FormLabel>Description</FormLabel><Textarea rows={2} value={form.description || ''} onChange={set('description')} /></FormControl>
            <FormControl>
              <FormLabel>Couleur</FormLabel>
              <Select value={form.color || 'blue'} onChange={set('color')}>{PORTFOLIO_COLORS.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
            </FormControl>
          </VStack>
        </ModalBody>
        <ModalFooter>
          <Button variant="ghost" mr={3} onClick={onClose}>Annuler</Button>
          <Button colorScheme="blue" onClick={save}>Enregistrer</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function ClientPortalAccess({ client }) {
  const toast = useToast();
  const [access, setAccess] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [handover, setHandover] = useState(null);

  useEffect(() => {
    setAccess(undefined);
    setHandover(null);
    api(`/api/finance/clients/${client.id}/portal-access`).then((data) => setAccess(data.access)).catch(() => setAccess(null));
  }, [client.id]);

  const send = async () => {
    if (access && !window.confirm('Un nouveau mot de passe provisoire sera envoyé et le mot de passe actuel du client ne fonctionnera plus. Continuer ?')) return;
    setBusy(true);
    try {
      const data = await api(`/api/finance/clients/${client.id}/portal-access`, { method: 'POST', body: JSON.stringify({}) });
      setAccess(data.access);
      setHandover(data.emailSent ? null : data.temporaryPassword);
      toast({
        status: data.emailSent ? 'success' : 'warning',
        title: data.emailSent ? `Identifiants envoyés à ${data.access.email}` : 'Accès créé, e-mail non envoyé',
        description: data.emailSent ? undefined : 'Le compte NoReply n’est pas connecté : transmettez vous-même les identifiants affichés.',
        duration: data.emailSent ? 4000 : 9000,
      });
    } catch (e) {
      toast({ status: 'error', title: 'Accès non créé', description: e.message });
    } finally { setBusy(false); }
  };

  const disable = async () => {
    if (!window.confirm('Désactiver le Compte RBE de ce client ? Il ne pourra plus se connecter.')) return;
    setBusy(true);
    try {
      const data = await api(`/api/finance/clients/${client.id}/portal-access`, { method: 'DELETE' });
      setAccess(data.access);
      setHandover(null);
    } catch (e) {
      toast({ status: 'error', title: 'Désactivation impossible', description: e.message });
    } finally { setBusy(false); }
  };

  const state = !access ? null
    : !access.isActive ? { label: 'Désactivé', color: 'gray' }
      : access.temporaryPasswordExpired ? { label: 'Mot de passe provisoire expiré', color: 'red' }
        : access.mustChangePassword ? { label: 'En attente de première connexion', color: 'orange' }
          : { label: 'Actif', color: 'green' };

  return (
    <Box mb={4} p={3} borderWidth="1px" borderRadius="md">
      <HStack justify="space-between" align="flex-start" flexWrap="wrap" gap={2}>
        <Box>
          <HStack mb={1}><Heading size="sm">Compte RBE</Heading>{state && <Badge colorScheme={state.color}>{state.label}</Badge>}</HStack>
          {access === undefined ? <Spinner size="sm" /> : access ? (
            <Text fontSize="sm" color="gray.600">
              Identifiant <b>{access.identifier}</b> · {access.email}
              {access.lastLoginAt ? ` · dernière connexion le ${fmtDate(access.lastLoginAt)}` : ' · jamais connecté'}
            </Text>
          ) : (
            <Text fontSize="sm" color="gray.600">
              {client.email
                ? `Ce client n’a pas encore d’accès à son espace sur le site. Les identifiants seront envoyés à ${client.email}.`
                : 'Renseignez l’adresse e-mail du client dans sa fiche pour lui ouvrir un accès.'}
            </Text>
          )}
        </Box>
        {access !== undefined && (
          <HStack>
            <Button size="sm" colorScheme="blue" onClick={send} isLoading={busy} isDisabled={!access && !client.email}>
              {access ? 'Renvoyer un mot de passe provisoire' : 'Créer l’accès et envoyer les identifiants'}
            </Button>
            {access?.isActive && <Button size="sm" variant="ghost" colorScheme="red" onClick={disable} isDisabled={busy}>Désactiver</Button>}
          </HStack>
        )}
      </HStack>
      {handover && access && (
        <Box mt={3} p={3} bg="orange.50" borderRadius="md" fontSize="sm">
          <Text fontWeight="bold" mb={1}>À transmettre au client (affiché une seule fois)</Text>
          <Text>Identifiant : <b>{access.identifier}</b></Text>
          <Text>Mot de passe provisoire : <b>{handover}</b></Text>
        </Box>
      )}
    </Box>
  );
}

function ClientInstallmentPlans({ client }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [choice, setChoice] = useState('');
  const [busy, setBusy] = useState(false);
  const [deposit, setDeposit] = useState({ planId: '', amount: '', date: new Date().toISOString().slice(0, 10) });

  const load = useCallback(() => api(`/api/finance/clients/${client.id}/installment-plans`)
    .then(setData).catch(() => setData({ shared: [], available: [] })), [client.id]);
  useEffect(() => { setData(null); setChoice(''); load(); }, [load]);

  const change = async (operationId, method) => {
    if (method === 'DELETE' && !window.confirm('Retirer cet échéancier de l’espace du client ? Les signatures déjà faites restent conservées.')) return;
    setBusy(true);
    try {
      await api(`/api/finance/clients/${client.id}/installment-plans/${operationId}`, { method });
      setChoice('');
      await load();
    } catch (e) {
      toast({ status: 'error', title: method === 'PUT' ? 'Envoi impossible' : 'Retrait impossible', description: e.message });
    } finally { setBusy(false); }
  };

  const addDeposit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api(`/api/finance/scheduled-operations/${deposit.planId}/payments`, { method: 'POST', body: JSON.stringify({ amount: deposit.amount, period: deposit.date }) });
      setDeposit({ planId: '', amount: '', date: new Date().toISOString().slice(0, 10) });
      await load();
      toast({ status: 'success', title: 'Dépôt enregistré', description: 'Le client le voit dans son Compte RBE et peut le valider.' });
    } catch (e) {
      toast({ status: 'error', title: 'Dépôt non enregistré', description: e.message });
    } finally { setBusy(false); }
  };

  const label = (plan) => `${plan.reference} — ${plan.purpose || 'sans objet'} (${eur(plan.totalAmount)})`;
  const day = (value) => String(value || '').split('-').reverse().join('/');

  return (
    <Box mb={4} p={3} borderWidth="1px" borderRadius="md">
      <Heading size="sm" mb={1}>Échéanciers</Heading>
      <Text fontSize="sm" color="gray.600" mb={2}>L’échéancier envoyé apparaît dans le Compte RBE du client, qui le signe. Chaque dépôt saisi ici lui est ensuite présenté pour validation.</Text>
      {data === null ? <Spinner size="sm" /> : (
        <>
          {data.shared.length === 0 && <Text fontSize="sm" color="gray.500" mb={2}>Aucun échéancier envoyé à ce client.</Text>}
          {data.shared.map((plan) => (
            <Box key={plan.id} fontSize="sm" py={2} borderBottomWidth="1px">
              <HStack justify="space-between" align="flex-start">
                <Box>
                  <Text fontWeight="600">
                    {plan.reference} — {plan.purpose || 'sans objet'}
                    {plan.signature
                      ? <Tooltip label={`Signé par ${plan.signature.signerName} le ${new Date(plan.signature.signedAt).toLocaleString('fr-FR')} · empreinte ${plan.signature.documentSha256.slice(0, 16)}…`}><Badge ml={2} colorScheme="green">Signé par le client</Badge></Tooltip>
                      : <Badge ml={2} colorScheme="orange">En attente de signature</Badge>}
                  </Text>
                  <Text color="gray.600">{plan.installments} échéance(s) · {eur(plan.paidAmount)} réglés sur {eur(plan.totalAmount)} · reste {eur(plan.remainingAmount)}</Text>
                </Box>
                <HStack flexShrink={0}>
                  <Button size="xs" colorScheme="blue" variant="outline" isDisabled={busy || plan.remainingAmount <= 0} onClick={() => setDeposit((current) => ({ ...current, planId: current.planId === plan.id ? '' : plan.id }))}>Saisir un dépôt</Button>
                  <Button size="xs" variant="ghost" colorScheme="red" isDisabled={busy} onClick={() => change(plan.id, 'DELETE')}>Retirer</Button>
                </HStack>
              </HStack>
              {plan.payments.map((payment) => (
                <Text key={payment.id} pl={3} mt={1}>
                  Dépôt du {day(payment.period)} : <b>{eur(payment.amount)}</b>{' '}
                  {payment.validation
                    ? <Tooltip label={`Validé par ${payment.validation.signerName} le ${new Date(payment.validation.signedAt).toLocaleString('fr-FR')}`}><Badge colorScheme="green" variant="outline">Validé par le client</Badge></Tooltip>
                    : <Badge colorScheme="orange" variant="outline">{plan.signature ? 'En attente de validation' : 'Validation possible après signature'}</Badge>}
                </Text>
              ))}
              {deposit.planId === plan.id && (
                <HStack as="form" onSubmit={addDeposit} mt={2} align="flex-end" flexWrap="wrap">
                  <FormControl isRequired w="150px"><FormLabel fontSize="xs" mb={1}>Somme déposée (€)</FormLabel><Input size="sm" type="number" min="0.01" step="0.01" max={plan.remainingAmount} value={deposit.amount} onChange={(e) => setDeposit((current) => ({ ...current, amount: e.target.value }))} /></FormControl>
                  <FormControl isRequired w="170px"><FormLabel fontSize="xs" mb={1}>Date du dépôt</FormLabel><Input size="sm" type="date" value={deposit.date} onChange={(e) => setDeposit((current) => ({ ...current, date: e.target.value }))} /></FormControl>
                  <Button size="sm" type="submit" colorScheme="blue" isLoading={busy}>Enregistrer le dépôt</Button>
                </HStack>
              )}
            </Box>
          ))}
          <HStack mt={3}>
            <Select size="sm" placeholder={data.available.length ? 'Choisir un échéancier à envoyer…' : 'Aucun échéancier disponible'} value={choice} onChange={(e) => setChoice(e.target.value)} isDisabled={!data.available.length}>
              {data.available.map((plan) => <option key={plan.id} value={plan.id}>{label(plan)}</option>)}
            </Select>
            <Button size="sm" colorScheme="blue" flexShrink={0} isDisabled={!choice} isLoading={busy} onClick={() => change(choice, 'PUT')}>Envoyer pour signature</Button>
          </HStack>
          <Text fontSize="xs" color="gray.500" mt={1}>Les échéanciers se créent dans Finance &gt; Opérations programmées. Un dépôt saisi ici y est aussi comptabilisé.</Text>
        </>
      )}
    </Box>
  );
}
function ClientDetail({ client, portfolios, onClose, onEdit, onNewDocument, onStatusChange, onAssign }) {
  const [docs, setDocs] = useState(null);
  const [signatures, setSignatures] = useState({});
  useEffect(() => {
    if (!client) return;
    setDocs(null);
    setSignatures({});
    api(`/api/finance/clients/${client.id}/documents`).then(setDocs).catch(() => setDocs([]));
    api(`/api/finance/clients/${client.id}/portal-signatures`)
      .then((data) => setSignatures(Object.fromEntries((data.signatures || []).map((s) => [s.documentId, s]))))
      .catch(() => {});
  }, [client]);
  if (!client) return null;
  const s = client.stats;
  const portfolio = portfolios.find((p) => p.id === client.portfolioId);
  const list = docs || [];
  const quotes = list.filter((d) => d.type === 'QUOTE');
  const sentQuotes = quotes.filter((d) => getDocStatus(d) !== 'DRAFT');
  const wonQuotes = quotes.filter((d) => ['ACCEPTED', 'DEPOSIT_PAID'].includes(getDocStatus(d)));
  const acceptance = sentQuotes.length ? Math.round((wonQuotes.length / sentQuotes.length) * 100) : null;
  const average = s.quotes ? s.quotedTotal / s.quotes : 0;
  const overdue = list.filter((d) => d.type === 'INVOICE' && ['SENT', 'PENDING_PAYMENT', 'DEPOSIT_PAID'].includes(getDocStatus(d)) && d.dueDate && new Date(d.dueDate) < new Date());
  return (
    <Modal isOpen onClose={onClose} size="4xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          {client.company || client.name}
          <HStack mt={1} spacing={2}>
            <Badge>{TYPES[client.type] || client.type}</Badge>
            <Badge colorScheme={STATUS_COLORS[client.status]}>{STATUSES[client.status]}</Badge>
            <Menu>
              <MenuButton as={Button} size="xs" variant="outline" rightIcon={<FiChevronDown />}>
                {portfolio ? <Badge colorScheme={portfolio.color || 'blue'}>{portfolio.name}</Badge> : 'Attribuer à un portefeuille'}
              </MenuButton>
              <MenuList fontSize="sm" fontWeight="normal">
                <MenuOptionGroup title="Portefeuille" type="radio" value={client.portfolioId || ''}>
                  <MenuItemOption value="" onClick={() => onAssign(client, null)}>Aucun portefeuille</MenuItemOption>
                  {portfolios.map((x) => <MenuItemOption key={x.id} value={x.id} onClick={() => onAssign(client, x.id)}>{x.name}</MenuItemOption>)}
                </MenuOptionGroup>
              </MenuList>
            </Menu>
          </HStack>
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <SimpleGrid columns={{ base: 2, md: 5 }} spacing={3} mb={4}>
            <Stat><StatLabel>Devisé</StatLabel><StatNumber fontSize="lg">{eur(s.quotedTotal)}</StatNumber></Stat>
            <Stat><StatLabel>Facturé</StatLabel><StatNumber fontSize="lg">{eur(s.invoicedTotal)}</StatNumber></Stat>
            <Stat><StatLabel>Encaissé</StatLabel><StatNumber fontSize="lg">{eur(s.paidTotal)}</StatNumber></Stat>
            <Stat><StatLabel>En attente</StatLabel><StatNumber fontSize="lg" color={s.outstanding > 0 ? 'orange.500' : undefined}>{eur(s.outstanding)}</StatNumber></Stat>
            <Stat><StatLabel>Dernière activité</StatLabel><StatNumber fontSize="lg">{fmtDate(s.lastActivity)}</StatNumber></Stat>
          </SimpleGrid>
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={3} mb={4} p={3} bg="gray.50" borderRadius="md">
            <Stat size="sm"><StatLabel>Devis / Factures</StatLabel><StatNumber fontSize="md">{s.quotes} / {s.invoices}</StatNumber></Stat>
            <Stat size="sm"><StatLabel>Panier moyen (devis)</StatLabel><StatNumber fontSize="md">{eur(average)}</StatNumber></Stat>
            <Stat size="sm"><StatLabel>Taux d'acceptation</StatLabel><StatNumber fontSize="md">{acceptance === null ? '—' : `${acceptance} %`}</StatNumber></Stat>
            <Stat size="sm"><StatLabel>Factures en retard</StatLabel><StatNumber fontSize="md" color={overdue.length ? 'red.500' : undefined}>{overdue.length}</StatNumber></Stat>
          </SimpleGrid>
          <VStack align="stretch" spacing={1} mb={4} fontSize="sm">
            {client.address && <Text whiteSpace="pre-line">{client.address}</Text>}
            {(client.email || client.phone) && <Text>{[client.email, client.phone].filter(Boolean).join(' · ')}</Text>}
            {(client.siret || client.vatNumber) && <Text color="gray.500">{[client.siret && `SIRET ${client.siret}`, client.vatNumber && `TVA ${client.vatNumber}`].filter(Boolean).join(' · ')}</Text>}
            {(client.contacts || []).map((c, i) => (
              <Text key={i}>👤 {[c.name, c.role, c.email, c.phone].filter(Boolean).join(' · ')}</Text>
            ))}
            {client.notes && <Text color="gray.500" whiteSpace="pre-line">{client.notes}</Text>}
          </VStack>
          <ClientPortalAccess client={client} />
          <ClientInstallmentPlans client={client} />
          <Heading size="sm" mb={2}>Documents</Heading>
          {docs === null ? <Spinner /> : docs.length === 0 ? <Text color="gray.500" fontSize="sm">Aucun document pour ce client.</Text> : (
            <Table size="sm">
              <Thead><Tr><Th>N°</Th><Th>Objet</Th><Th>Date</Th><Th isNumeric>Montant</Th><Th>Statut</Th></Tr></Thead>
              <Tbody>
                {docs.map((d) => (
                  <Tr key={d.id}>
                    <Td><Badge colorScheme={d.type === 'INVOICE' ? 'purple' : 'blue'} mr={2}>{d.type === 'INVOICE' ? 'Facture' : 'Devis'}</Badge>{d.number}</Td>
                    <Td>
                      {d.title}
                      {signatures[d.id] && (
                        <Tooltip label={`Signature électronique : « ${signatures[d.id].mention} » par ${signatures[d.id].signerName}${signatures[d.id].signerRole ? `, ${signatures[d.id].signerRole}` : ''}, le ${new Date(signatures[d.id].signedAt).toLocaleString('fr-FR')} · IP ${signatures[d.id].ipAddress || 'inconnue'} · empreinte ${signatures[d.id].documentSha256.slice(0, 16)}…`}>
                          <Badge ml={2} colorScheme="green" variant="outline">Signé en ligne</Badge>
                        </Tooltip>
                      )}
                    </Td>
                    <Td>{fmtDate(d.date)}</Td>
                    <Td isNumeric>{eur(docAmount(d))}</Td>
                    <Td onClick={(e) => e.stopPropagation()}>
                      <Menu>
                        <MenuButton as={Button} size="xs" variant="ghost" colorScheme={getStatusMeta(d).color} rightIcon={<FiChevronDown />}>{getStatusMeta(d).label}</MenuButton>
                        <MenuList>
                          {FOLLOW_UP[d.type === 'INVOICE' ? 'INVOICE' : 'QUOTE'].map((code) => (
                            <MenuItem key={code} onClick={() => onStatusChange(d, code, () => setDocs((cur) => (cur || []).map((x) => (x.id === d.id ? { ...x, [d.type === 'INVOICE' ? 'invoiceStatus' : 'quoteStatus']: code } : x))))}>
                              {(d.type === 'INVOICE' ? INVOICE_STATUSES : QUOTE_STATUSES)[code]?.label || code}
                            </MenuItem>
                          ))}
                        </MenuList>
                      </Menu>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
                  </ModalBody>
        <ModalFooter gap={2}>
          <Button leftIcon={<FiEdit2 />} variant="outline" onClick={() => onEdit(client)}>Modifier la fiche</Button>
          <Button leftIcon={<FiFileText />} colorScheme="blue" variant="outline" onClick={() => onNewDocument(client, 'QUOTE')}>Nouveau devis</Button>
          <Button leftIcon={<FiFileText />} colorScheme="purple" onClick={() => onNewDocument(client, 'INVOICE')}>Nouvelle facture</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

const normKey = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Fidélité : nombre de projets distincts menés à terme (plusieurs devis ou factures pour un même objet = 1 seul projet)
const computeLoyalty = (clientDocs) => {
  const projects = new Set();
  for (const d of clientDocs) {
    if (d.archived) continue;
    const status = getDocStatus(d);
    const won = d.type === 'INVOICE'
      ? ['ACCEPTED', 'SENT', 'PENDING_PAYMENT', 'DEPOSIT_PAID', 'PAID'].includes(status)
      : ['ACCEPTED', 'DEPOSIT_PAID'].includes(status);
    if (won) projects.add(normKey(d.title) || d.id);
  }
  const count = projects.size;
  if (count >= 3) return { count, label: 'Fidèle', color: 'green' };
  if (count === 2) return { count, label: 'Régulier', color: 'blue' };
  if (count === 1) return { count, label: 'Nouveau', color: 'cyan' };
  return { count, label: 'À convaincre', color: 'gray' };
};

function PortfolioDetail({ portfolio, clients, documents, onClose, onOpenClient }) {
  if (!portfolio) return null;
  const rows = clients
    .filter((c) => c.portfolioId === portfolio.id)
    .map((c) => ({ client: c, loyalty: computeLoyalty(documents.filter((d) => d.clientId === c.id)) }))
    .sort((a, b) => b.loyalty.count - a.loyalty.count || b.client.stats.invoicedTotal - a.client.stats.invoicedTotal);
  const totalRevenue = rows.reduce((s, r) => s + r.client.stats.invoicedTotal, 0);
  const totalPaid = rows.reduce((s, r) => s + r.client.stats.paidTotal, 0);
  const loyal = rows.filter((r) => r.loyalty.count >= 2).length;
  return (
    <Modal isOpen onClose={onClose} size="4xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          <HStack spacing={2}><Badge colorScheme={portfolio.color || 'blue'} fontSize="sm">{portfolio.name}</Badge><Text>Domaine : {portfolio.name}</Text></HStack>
          {portfolio.description && <Text fontSize="sm" fontWeight="normal" color="gray.600" mt={1}>{portfolio.description}</Text>}
        </ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          <SimpleGrid columns={{ base: 2, md: 4 }} spacing={3} mb={4}>
            <Stat size="sm"><StatLabel>Clients</StatLabel><StatNumber fontSize="lg">{rows.length}</StatNumber></Stat>
            <Stat size="sm"><StatLabel>Réguliers et fidèles</StatLabel><StatNumber fontSize="lg">{loyal}</StatNumber></Stat>
            <Stat size="sm"><StatLabel>CA facturé</StatLabel><StatNumber fontSize="lg">{eur(totalRevenue)}</StatNumber></Stat>
            <Stat size="sm"><StatLabel>Encaissé</StatLabel><StatNumber fontSize="lg">{eur(totalPaid)}</StatNumber></Stat>
          </SimpleGrid>
          {rows.length === 0 ? <Text color="gray.500">Aucun client dans ce portefeuille. Attribuez-en depuis la section Clients.</Text> : (
            <Table size="sm">
              <Thead><Tr><Th>Client</Th><Th>Fidélité</Th><Th isNumeric>Projets</Th><Th isNumeric>CA facturé</Th><Th isNumeric>Encaissé</Th><Th>Dernière activité</Th></Tr></Thead>
              <Tbody>
                {rows.map(({ client: c, loyalty }) => (
                  <Tr key={c.id} cursor="pointer" _hover={{ bg: 'blackAlpha.50' }} onClick={() => onOpenClient(c)}>
                    <Td><Text fontWeight="semibold">{c.company || c.name}</Text><Text fontSize="xs" color="gray.500">{portfolio.name}</Text></Td>
                    <Td><Badge colorScheme={loyalty.color}>{loyalty.label}</Badge></Td>
                    <Td isNumeric>{loyalty.count}</Td>
                    <Td isNumeric fontWeight="bold">{eur(c.stats.invoicedTotal)}</Td>
                    <Td isNumeric>{eur(c.stats.paidTotal)}</Td>
                    <Td>{fmtDate(c.stats.lastActivity)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
          <Text fontSize="xs" color="gray.500" mt={3}>Projets : un même objet avec plusieurs devis ou factures ne compte qu'une fois. 1 projet = Nouveau, 2 = Régulier, 3 et plus = Fidèle.</Text>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

export default function ClientsPortfolio() {
  const toast = useToast();
  const cardBg = useColorModeValue('white', 'gray.800');
  const [clients, setClients] = useState([]);
  const [portfolios, setPortfolios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [portfolioFilter, setPortfolioFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [editingClient, setEditingClient] = useState(null);
  const [editingPortfolio, setEditingPortfolio] = useState(null);
  const [wizard, setWizard] = useState({ open: false, client: null, type: 'QUOTE', doc: null });
  const [section, setSection] = useState('overview');
  const [openPortfolioId, setOpenPortfolioId] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [docTypeFilter, setDocTypeFilter] = useState('');
  const [docClientFilter, setDocClientFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [importing, setImporting] = useState(false);
  
  const clientModal = useDisclosure();
  const portfolioModal = useDisclosure();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let [c, p, d] = await Promise.all([api('/api/finance/clients'), api('/api/finance/portfolios'), api('/api/finance/documents')]);
      // Fusion : le portefeuille audiovisuel de Gaëlle est le maître, le doublon « Audiovisuel & tournages » est absorbé
      const master = p.find((x) => /ga[eë]lle/i.test(x.ownerName || ''));
      const dup = master && p.find((x) => x.id !== master.id && x.name.trim().toLowerCase() === HISTORY_PORTFOLIOS[0].name.toLowerCase());
      if (dup) {
        for (const cl of c.filter((x) => x.portfolioId === dup.id)) {
          await api(`/api/finance/clients/${cl.id}`, { method: 'PUT', body: JSON.stringify({ ...cl, portfolioId: master.id }) });
        }
        await api(`/api/finance/portfolios/${dup.id}`, { method: 'DELETE' });
        [c, p] = await Promise.all([api('/api/finance/clients'), api('/api/finance/portfolios')]);
      }
      setDocuments(Array.isArray(d) ? d : []);
      setClients(c);
      setPortfolios(p);
      setSelected((cur) => (cur ? c.find((x) => x.id === cur.id) || null : null));
    } catch (e) {
      toast({ status: 'error', title: 'Chargement impossible', description: `${e.message} (tables non migrées ?)` });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      if (portfolioFilter === '__none__' ? c.portfolioId : portfolioFilter && c.portfolioId !== portfolioFilter) return false;
      if (statusFilter && c.status !== statusFilter) return false;
      if (typeFilter && c.type !== typeFilter) return false;
      if (!q) return true;
      return [c.name, c.company, c.email, c.phone, c.address].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [clients, query, portfolioFilter, statusFilter, typeFilter]);

  const importExisting = async () => {
    try {
      const r = await api('/api/finance/clients/import-from-documents', { method: 'POST' });
      toast({ status: 'success', title: 'Import terminé', description: `${r.created} client(s) créé(s), ${r.linked} document(s) rattaché(s).` });
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Import impossible', description: e.message });
    }
  };

  const importHistory = async () => {
    if (!window.confirm(`Importer ${HISTORY_DOCUMENTS.length} devis/factures historiques (2025-2026) avec leurs clients et portefeuilles ? Les documents déjà présents (même type et numéro) sont ignorés.`)) return;
    setImporting(true);
    try {
      await preloadDefaultLogo();
      const portfolioIds = new Map(portfolios.map((p) => [p.name.trim().toLowerCase(), p.id]));
      // Le portefeuille audiovisuel est fusionné avec celui géré par Gaëlle s'il existe
      const gaelle = portfolios.find((p) => /ga[eë]lle/i.test(p.ownerName || ''));
      const avName = HISTORY_PORTFOLIOS[0].name.toLowerCase();
      if (gaelle) portfolioIds.set(avName, gaelle.id);
      else if (portfolioIds.has(avName)) {
        const av = portfolios.find((p) => p.name.trim().toLowerCase() === avName);
        await api(`/api/finance/portfolios/${av.id}`, { method: 'PUT', body: JSON.stringify({ ...av, ownerName: 'Gaëlle' }) });
      }
      for (const p of HISTORY_PORTFOLIOS) {
        if (!portfolioIds.has(p.name.toLowerCase())) {
          const body = p.name === HISTORY_PORTFOLIOS[0].name ? { ...p, ownerName: 'Gaëlle' } : p;
          const saved = await api('/api/finance/portfolios', { method: 'POST', body: JSON.stringify(body) });
          portfolioIds.set(p.name.toLowerCase(), saved.id);
        }
      }
      const clientIds = new Map(clients.map((c) => [normalizeKey(c.company || c.name), c.id]));
      const clientRows = {};
      for (const [key, c] of Object.entries(HISTORY_CLIENTS)) {
        clientRows[key] = c;
        let id = clientIds.get(normalizeKey(c.name));
        if (!id) {
          const contact = c.contact || {};
          const saved = await api('/api/finance/clients', {
            method: 'POST',
            body: JSON.stringify({
              name: c.name, type: c.type, status: 'ACTIVE', address: c.address, portfolioId: portfolioIds.get(c.portfolio.toLowerCase()) || null,
              email: contact.email || null, phone: contact.phone || null, contacts: c.contact ? [{ ...contact, role: '' }] : []
            })
          });
          id = saved.id;
          clientIds.set(normalizeKey(c.name), id);
        } else if (c.portfolio === HISTORY_PORTFOLIOS[0].name) {
          // Client déjà présent : on le rattache quand même au portefeuille audiovisuel
          const existingClient = clients.find((x) => x.id === id);
          const target = portfolioIds.get(avName);
          if (existingClient && target && existingClient.portfolioId !== target) {
            await api(`/api/finance/clients/${id}`, { method: 'PUT', body: JSON.stringify({ ...existingClient, portfolioId: target }) });
          }
        }
        clientRows[key] = { ...c, id };
      }
      const existing = new Set(documents.map((d) => `${d.type}|${d.number}`));
      let created = 0;
      let skipped = 0;
      for (const d of HISTORY_DOCUMENTS) {
        if (existing.has(`${d.type}|${d.number}`)) { skipped += 1; continue; }
        const c = clientRows[d.client];
        const contact = d.contact || c.contact || {};
        const totals = computeTotals(d.pricing);
        const doc = {
          type: d.type, number: d.number, title: d.title, date: d.date, dueDate: d.dueDate || '',
          clientName: contact.name || '', clientCompany: c.name, clientAddress: c.address || '',
          clientContacts: [contact.email, contact.phone].filter(Boolean).join(' · '),
          paymentTerms: d.paymentTerms || '30', notes: d.notes || '', pricing: d.pricing, sourceQuoteNumber: d.sourceQuote || ''
        };
        await api('/api/finance/documents', {
          method: 'POST',
          body: JSON.stringify({
            type: d.type, number: d.number, title: d.title, date: d.date, dueDate: d.dueDate || null,
            amountExcludingTax: totals.netHT, taxRate: 0, taxAmount: 0, amount: totals.total,
            destinataireName: doc.clientName || null, destinataireSociete: c.name, destinataireAdresse: c.address || null,
            destinataireContacts: doc.clientContacts || null, clientId: c.id, notes: doc.notes || null, paymentTerms: doc.paymentTerms,
            pricingData: JSON.stringify(d.pricing), htmlContent: renderTemplate(DEFAULT_TEMPLATE, doc),
            historical: true, status: d.status, amountPaid: d.status === 'PAID' ? totals.total : 0
          })
        });
        created += 1;
      }
      toast({ status: 'success', title: 'Historique importé', description: `${created} document(s) créé(s), ${skipped} déjà présent(s).` });
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Import de l’historique interrompu', description: e.message });
      load();
    } finally {
      setImporting(false);
    }
  };

  const removeClient = async (client) => {
    if (!window.confirm(`Supprimer le client « ${client.company || client.name} » ?`)) return;
    try {
      await api(`/api/finance/clients/${client.id}`, { method: 'DELETE' });
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Suppression impossible', description: e.message });
    }
  };

  const removePortfolio = async (portfolio) => {
    if (!window.confirm(`Supprimer le portefeuille « ${portfolio.name} » ? Ses clients seront conservés, sans portefeuille.`)) return;
    try {
      await api(`/api/finance/portfolios/${portfolio.id}`, { method: 'DELETE' });
      if (portfolioFilter === portfolio.id) setPortfolioFilter('');
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Suppression impossible', description: e.message });
    }
  };

  const saveDocument = async (doc) => {
    const payload = {
      type: doc.type,
      number: doc.number,
      title: doc.title,
      description: doc.description || null,
      date: doc.date,
      dueDate: doc.dueDate || null,
      amountExcludingTax: doc.totals?.subtotal || 0,
      taxRate: doc.totals?.taxRate || 0,
      taxAmount: doc.totals?.taxAmount || 0,
      amount: doc.totals?.total || 0,
      eventId: doc.eventId || null,
      memberId: doc.memberId || null,
      destinataireName: doc.clientName || null,
      destinataireAdresse: doc.clientAddress || null,
      destinataireSociete: doc.clientCompany || null,
      destinataireContacts: doc.clientContacts || null,
      clientId: doc.clientId || (doc.id ? '' : null),
      notes: doc.notes || null,
      paymentTerms: doc.paymentTerms || '30',
      templateId: doc.templateId && doc.templateId !== '__default__' ? doc.templateId : null,
      pricingData: doc.pricing ? JSON.stringify(doc.pricing) : null,
      htmlContent: doc.htmlContent || null
    };
    if (doc.mode === 'import' && doc.uploadedFile) {
      payload.documentUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(doc.uploadedFile);
      });
    }
    if (!doc.id) {
      payload.quoteStatus = doc.type === 'QUOTE' ? 'DRAFT' : null;
      payload.invoiceStatus = doc.type === 'INVOICE' ? 'DRAFT' : null;
      payload.amountPaid = 0;
    }
    const saved = await api(doc.id ? `/api/finance/documents/${encodeURIComponent(doc.id)}` : '/api/finance/documents', { method: doc.id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
    toast({ status: 'success', title: `${doc.type === 'QUOTE' ? 'Devis' : 'Facture'} ${doc.id ? 'mis(e) à jour' : 'créé(e)'}`, description: `${saved.number} - ${saved.title}` });
    load();
  };

  const changeStatus = async (doc, status, reload = true) => {
    try {
      await api(`/api/finance/documents/${encodeURIComponent(doc.id)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      toast({ status: 'success', title: 'Statut mis à jour' });
      setDocuments((cur) => cur.map((x) => (x.id === doc.id ? { ...x, [doc.type === 'INVOICE' ? 'invoiceStatus' : 'quoteStatus']: status } : x)));
      if (reload) load();
    } catch (e) {
      toast({ status: 'error', title: 'Changement de statut impossible', description: e.message });
    }
  };
  const printDocument = (doc) => {
    if (doc.htmlContent) printHtml(doc.htmlContent);
    else if (doc.documentUrl) window.open(doc.documentUrl, '_blank', 'noopener');
    else toast({ status: 'info', title: 'Aucun document généré', description: 'Modifiez le document pour générer son aperçu.' });
  };

  const archiveDocument = async (doc, archived) => {
    try {
      await api(`/api/finance/documents/${encodeURIComponent(doc.id)}/archive`, { method: 'PATCH', body: JSON.stringify({ archived }) });
      toast({ status: 'success', title: archived ? 'Document archivé' : 'Document restauré' });
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Archivage impossible', description: e.message });
    }
  };

  const deleteDocument = async (doc) => {
    if (!window.confirm('Supprimer définitivement ce document ? (Vous pouvez aussi l\'archiver)')) return;
    try {
      await api(`/api/finance/documents/${encodeURIComponent(doc.id)}`, { method: 'DELETE' });
      toast({ status: 'success', title: 'Document supprimé' });
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Suppression impossible', description: e.message });
    }
  };
  const portfolioName = (id) => portfolios.find((p) => p.id === id);

  const assignPortfolio = async (client, portfolioId) => {
    try {
      const { stats, ...fields } = client;
      await api(`/api/finance/clients/${client.id}`, { method: 'PUT', body: JSON.stringify({ ...fields, portfolioId: portfolioId || null }) });
      toast({ status: 'success', title: portfolioId ? `Client rattaché à « ${portfolioName(portfolioId)?.name} »` : 'Client retiré du portefeuille' });
      load();
    } catch (e) {
      toast({ status: 'error', title: 'Attribution impossible', description: e.message });
    }
  };

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (!!d.archived !== showArchived) return false;
      if (docTypeFilter && d.type !== docTypeFilter) return false;
      if (docClientFilter === '__none__' ? d.clientId : docClientFilter && d.clientId !== docClientFilter) return false;
      if (!q) return true;
      return [d.number, d.title, d.destinataireName, d.destinataireSociete].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [documents, query, docTypeFilter, docClientFilter, showArchived]);

  const openWizard = (patch) => setWizard({ open: true, client: null, type: 'QUOTE', doc: null, sourceQuote: null, ...patch });
  

  

  const searchBox = (placeholder) => (
    <InputGroup maxW="320px">
      <InputLeftElement pointerEvents="none"><FiSearch /></InputLeftElement>
      <Input bg={cardBg} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
    </InputGroup>
  );

  const documentsSection = (
    <VStack align="stretch" spacing={4}>
      <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4}>
        <Card bg={cardBg} variant="outline"><CardBody>
          <Stat size="sm"><StatLabel>Devis totaux</StatLabel><StatNumber>{documents.filter((d) => d.type === 'QUOTE').length}</StatNumber>
            <StatHelpText>{documents.filter((d) => d.type === 'QUOTE' && d.quoteStatus === 'ACCEPTED').length} acceptés</StatHelpText></Stat>
        </CardBody></Card>
        <Card bg={cardBg} variant="outline"><CardBody>
          <Stat size="sm"><StatLabel>Factures totales</StatLabel><StatNumber>{documents.filter((d) => d.type === 'INVOICE').length}</StatNumber>
            <StatHelpText>{documents.filter((d) => d.type === 'INVOICE' && d.invoiceStatus === 'PAID').length} payées</StatHelpText></Stat>
        </CardBody></Card>
        <Card bg={cardBg} variant="outline"><CardBody>
          <Stat size="sm"><StatLabel>CA devis acceptés</StatLabel>
            <StatNumber>{eur(documents.filter((d) => d.type === 'QUOTE' && d.quoteStatus === 'ACCEPTED').reduce((s, d) => s + Number(d.amount || 0), 0))}</StatNumber>
            <StatHelpText>En cours</StatHelpText></Stat>
        </CardBody></Card>
        <Card bg={cardBg} variant="outline"><CardBody>
          <Stat size="sm"><StatLabel>CA factures</StatLabel>
            <StatNumber>{eur(documents.filter((d) => d.type === 'INVOICE' && d.invoiceStatus === 'PAID').reduce((s, d) => s + Number(d.amount || 0), 0))}</StatNumber>
            <StatHelpText color="green.500">Encaissé</StatHelpText></Stat>
        </CardBody></Card>
      </SimpleGrid>

      <HStack wrap="wrap" spacing={2}>
        {searchBox('Rechercher un devis ou une facture…')}
        <Button size="sm" variant={docTypeFilter === '' ? 'solid' : 'outline'} colorScheme={docTypeFilter === '' ? 'rbe' : 'gray'} onClick={() => setDocTypeFilter('')}>Tous ({documents.length})</Button>
        <Button size="sm" variant={docTypeFilter === 'QUOTE' ? 'solid' : 'outline'} colorScheme={docTypeFilter === 'QUOTE' ? 'blue' : 'gray'} onClick={() => setDocTypeFilter('QUOTE')}>Devis ({documents.filter((d) => d.type === 'QUOTE').length})</Button>
        <Button size="sm" variant={docTypeFilter === 'INVOICE' ? 'solid' : 'outline'} colorScheme={docTypeFilter === 'INVOICE' ? 'purple' : 'gray'} onClick={() => setDocTypeFilter('INVOICE')}>Factures ({documents.filter((d) => d.type === 'INVOICE').length})</Button>
        <Select maxW="220px" size="sm" bg={cardBg} placeholder="Tous les clients" value={docClientFilter} onChange={(e) => setDocClientFilter(e.target.value)}>
          <option value="__none__">Sans fiche client</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
        </Select>
        <Button size="sm" leftIcon={<FiArchive />} variant={showArchived ? 'solid' : 'outline'} colorScheme={showArchived ? 'orange' : 'gray'} onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Voir les documents actifs' : `Archivés (${documents.filter((d) => d.archived).length})`}
        </Button>
        <Button size="sm" ml="auto" leftIcon={<FiPlus />} colorScheme="rbe" onClick={() => openWizard({ type: 'QUOTE' })}>Nouveau devis</Button>
        <Button size="sm" leftIcon={<FiPlus />} colorScheme="purple" onClick={() => openWizard({ type: 'INVOICE' })}>Nouvelle facture</Button>
      </HStack>

      <Card bg={cardBg} variant="outline">
        <CardBody p={0} overflowX="auto">
          {loading ? <Box textAlign="center" p={8}><Spinner size="lg" /></Box> : filteredDocs.length === 0 ? (
            <Text color="gray.500" py={8} textAlign="center">Aucun document.</Text>
          ) : (
            <Table variant="simple" size="sm">
              <Thead><Tr><Th>Type</Th><Th>Numéro</Th><Th>Titre</Th><Th>Client</Th><Th>Date</Th><Th isNumeric>Montant</Th><Th>Événement</Th><Th>Statut</Th></Tr></Thead>
              <Tbody>
                {filteredDocs.map((d) => (
                  <Tr key={d.id} _hover={{ bg: 'blackAlpha.50' }}>
                    <Td><Badge colorScheme={d.type === 'INVOICE' ? 'purple' : 'blue'}>{d.type === 'INVOICE' ? '📄 Facture' : '📝 Devis'}</Badge></Td>
                    <Td fontWeight="medium">{d.number || '—'}</Td>
                    <Td maxW="260px"><Text noOfLines={1}>{d.title || '—'}</Text></Td>
                    <Td>{d.destinataireSociete || d.destinataireName || '—'}{!d.clientId && <Tooltip label="Pas de fiche client : utilisez « Importer » dans Clients"><Badge ml={2} colorScheme="orange">libre</Badge></Tooltip>}</Td>
                    <Td>{fmtDate(d.date)}</Td>
                    <Td isNumeric fontWeight="bold">{eur(docAmount(d))}</Td>
                    <Td>{d.eventId ? <Badge colorScheme="cyan">{d.eventId}</Badge> : <Text fontSize="sm" color="gray.500">—</Text>}</Td>
                    <Td>
                      <Menu>
                        <MenuButton as={Button} size="xs" variant="ghost" colorScheme={getStatusMeta(d).color} rightIcon={<FiChevronDown />}>
                          <Badge colorScheme={getStatusMeta(d).color} variant="subtle">{getStatusMeta(d).label}</Badge>
                        </MenuButton>
                        <MenuList>
                          <MenuItem icon={<FiEdit2 />} onClick={() => openWizard({ doc: d, type: d.type })}>Modifier</MenuItem>
                          {d.type === 'QUOTE' && (
                            <MenuItem icon={<FiFileText />} onClick={() => openWizard({ sourceQuote: d, type: 'INVOICE' })}>Créer la facture</MenuItem>
                          )}
                          <MenuItem icon={<FiPrinter />} onClick={() => printDocument(d)}>Imprimer / PDF</MenuItem>
                          <MenuDivider />
                          <MenuOptionGroup title="Suivi" type="radio" value={getDocStatus(d)}>
                            {FOLLOW_UP[d.type === 'INVOICE' ? 'INVOICE' : 'QUOTE'].map((code) => (
                              <MenuItemOption key={code} value={code} onClick={() => changeStatus(d, code)}>
                                {(d.type === 'INVOICE' ? INVOICE_STATUSES : QUOTE_STATUSES)[code]?.label || code}
                              </MenuItemOption>
                            ))}
                          </MenuOptionGroup>
                          <MenuDivider />
                          <MenuItem icon={<FiArchive />} onClick={() => archiveDocument(d, !d.archived)}>{d.archived ? 'Restaurer' : 'Archiver'}</MenuItem>
                          <MenuItem icon={<FiTrash2 />} color="red.500" onClick={() => deleteDocument(d)}>Supprimer</MenuItem>
                        </MenuList>
                      </Menu>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
        </CardBody>
      </Card>
    </VStack>
  );

  const overviewSection = (() => {
    const live = documents.filter((d) => !d.archived);
    const sum = (arr) => arr.reduce((acc, d) => acc + Number(d.amount || 0), 0);
    const totals = clients.reduce((a, c) => ({
      quoted: a.quoted + c.stats.quotedTotal, invoiced: a.invoiced + c.stats.invoicedTotal,
      paid: a.paid + c.stats.paidTotal, outstanding: a.outstanding + c.stats.outstanding
    }), { quoted: 0, invoiced: 0, paid: 0, outstanding: 0 });
    const pipeline = live.filter((d) => d.type === 'QUOTE' && ['SENT', 'RENEGOTIATED'].includes(getDocStatus(d)));
    const toCollect = live.filter((d) => d.type === 'INVOICE' && ['SENT', 'PENDING_PAYMENT', 'DEPOSIT_PAID'].includes(getDocStatus(d)));
    const late = toCollect.filter((d) => d.dueDate && new Date(d.dueDate) < new Date());
    const top = [...clients].sort((a, b) => b.stats.invoicedTotal - a.stats.invoicedTotal).slice(0, 5);
    const recent = [...live].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 6);
    const inactiveSoon = clients.filter((c) => c.status === 'ACTIVE' && c.stats.lastActivity && (Date.now() - new Date(c.stats.lastActivity).getTime()) > 180 * 86400000);
    const byStatus = Object.keys(STATUSES).map((k) => ({ k, n: clients.filter((c) => c.status === k).length }));
    const clientName = (id, d) => { const c = clients.find((x) => x.id === id); return c ? (c.company || c.name) : (d.destinataireSociete || d.destinataireName || '—'); };
    const box = (title, children, extra) => (
      <Card bg={cardBg} variant="outline"><CardBody>
        <HStack justify="space-between" mb={3}><Heading size="sm">{title}</Heading>{extra}</HStack>
        {children}
      </CardBody></Card>
    );
    return (
      <VStack align="stretch" spacing={5}>
        <SimpleGrid columns={{ base: 2, md: 3, xl: 6 }} spacing={3}>
          {[
            ['Clients', clients.length, byStatus.map((b) => `${b.n} ${STATUSES[b.k].toLowerCase()}`).join(' · ')],
            ['Devisé', eur(totals.quoted), `${live.filter((d) => d.type === 'QUOTE').length} devis`],
            ['Facturé', eur(totals.invoiced), `${live.filter((d) => d.type === 'INVOICE').length} factures`],
            ['Encaissé', eur(totals.paid), totals.invoiced ? `${Math.round((totals.paid / totals.invoiced) * 100)} % du facturé` : '—'],
            ['En attente', eur(totals.outstanding), `${toCollect.length} facture(s) à suivre`],
            ['Pipeline devis', eur(sum(pipeline)), `${pipeline.length} devis en négociation`]
          ].map(([label, value, help]) => (
            <Card key={label} bg={cardBg} variant="outline"><CardBody>
              <Stat size="sm"><StatLabel>{label}</StatLabel><StatNumber fontSize="xl" color={label === 'En attente' && totals.outstanding > 0 ? 'orange.500' : undefined}>{value}</StatNumber><StatHelpText mb={0}>{help}</StatHelpText></Stat>
            </CardBody></Card>
          ))}
        </SimpleGrid>

        <SimpleGrid columns={{ base: 1, xl: 2 }} spacing={4}>
          {box('Meilleurs clients', top.length === 0 ? <Text color="gray.500" fontSize="sm">Aucun client. Utilisez « Importer depuis les documents ».</Text> : (
            <VStack align="stretch" spacing={2}>
              {top.map((c) => (
                <HStack key={c.id} justify="space-between" cursor="pointer" _hover={{ bg: 'gray.50' }} p={2} borderRadius="md" onClick={() => setSelected(c)}>
                  <Box minW={0}><Text fontWeight="600" noOfLines={1}>{c.company || c.name}</Text><Text fontSize="xs" color="gray.500">{c.stats.quotes} devis · {c.stats.invoices} factures</Text></Box>
                  <Box textAlign="right"><Text fontWeight="700">{eur(c.stats.invoicedTotal)}</Text>{c.stats.outstanding > 0 && <Text fontSize="xs" color="orange.500">{eur(c.stats.outstanding)} en attente</Text>}</Box>
                </HStack>
              ))}
            </VStack>
          ), <Button size="xs" variant="link" onClick={() => setSection('clients')}>Tous les clients</Button>)}

          {box('À encaisser', toCollect.length === 0 ? <Text color="gray.500" fontSize="sm">Aucune facture en attente.</Text> : (
            <VStack align="stretch" spacing={2}>
              {toCollect.slice(0, 6).map((d) => (
                <HStack key={d.id} justify="space-between" p={2} borderRadius="md" bg={late.includes(d) ? 'red.50' : undefined}>
                  <Box minW={0}><Text fontWeight="600" noOfLines={1}>{d.number} · {clientName(d.clientId, d)}</Text><Text fontSize="xs" color="gray.500">Échéance {fmtDate(d.dueDate)}</Text></Box>
                  <HStack><Badge colorScheme={getStatusMeta(d).color}>{getStatusMeta(d).label}</Badge><Text fontWeight="700">{eur(d.amount)}</Text></HStack>
                </HStack>
              ))}
            </VStack>
          ), late.length > 0 ? <Badge colorScheme="red"><HStack spacing={1}><FiAlertCircle /><span>{late.length} en retard</span></HStack></Badge> : null)}

          {box('Devis en cours de négociation', pipeline.length === 0 ? <Text color="gray.500" fontSize="sm">Aucun devis envoyé en attente de réponse.</Text> : (
            <VStack align="stretch" spacing={2}>
              {pipeline.slice(0, 6).map((d) => (
                <HStack key={d.id} justify="space-between" p={2}>
                  <Box minW={0}><Text fontWeight="600" noOfLines={1}>{d.number} · {clientName(d.clientId, d)}</Text><Text fontSize="xs" color="gray.500" noOfLines={1}>{d.title}</Text></Box>
                  <Text fontWeight="700">{eur(d.amount)}</Text>
                </HStack>
              ))}
            </VStack>
          ))}

          {box('Activité récente', recent.length === 0 ? <Text color="gray.500" fontSize="sm">Aucune activité.</Text> : (
            <VStack align="stretch" spacing={2}>
              {recent.map((d) => (
                <HStack key={d.id} justify="space-between" p={2}>
                  <Box minW={0}><Text fontWeight="600" noOfLines={1}>{d.type === 'INVOICE' ? 'Facture' : 'Devis'} {d.number} · {clientName(d.clientId, d)}</Text><Text fontSize="xs" color="gray.500">{fmtDate(d.date)}</Text></Box>
                  <Badge colorScheme={getStatusMeta(d).color}>{getStatusMeta(d).label}</Badge>
                </HStack>
              ))}
            </VStack>
          ), <Button size="xs" variant="link" onClick={() => setSection('documents')}>Tous les documents</Button>)}
        </SimpleGrid>

        {inactiveSoon.length > 0 && box('Clients à relancer (aucune activité depuis 6 mois)', (
          <HStack wrap="wrap" spacing={2}>
            {inactiveSoon.map((c) => <Tag key={c.id} cursor="pointer" onClick={() => setSelected(c)}><TagLabel>{c.company || c.name} · {fmtDate(c.stats.lastActivity)}</TagLabel></Tag>)}
          </HStack>
        ))}
      </VStack>
    );
  })();

  const clientsSection = (
    <VStack align="stretch" spacing={4}>
      <HStack wrap="wrap" spacing={3}>
        {searchBox('Rechercher un client…')}
        <Select maxW="220px" bg={cardBg} placeholder="Tous portefeuilles" value={portfolioFilter} onChange={(e) => setPortfolioFilter(e.target.value)}>
          <option value="__none__">Sans portefeuille</option>
          {portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select maxW="160px" bg={cardBg} placeholder="Tous statuts" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select maxW="180px" bg={cardBg} placeholder="Tous types" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Tooltip label="Crée les fiches clients à partir des devis et factures existants (sans doublons)">
          <Button leftIcon={<FiDownload />} variant="outline" onClick={importExisting}>Importer depuis les documents</Button>
        </Tooltip>
        <Tooltip label="Recrée les devis et factures 2025-2026 issus des PDF, rattachés à des clients et portefeuilles">
          <Button leftIcon={<FiDownload />} variant="outline" isLoading={importing} onClick={importHistory}>Importer l’historique</Button>
        </Tooltip>
      </HStack>
      <Card bg={cardBg} variant="outline">
        <CardBody overflowX="auto">
          {loading ? <Spinner /> : filtered.length === 0 ? (
            <VStack py={8} spacing={2}>
              <FiFolder size={32} />
              <Text color="gray.500">Aucun client. Créez-en un ou importez-les depuis vos devis existants.</Text>
            </VStack>
          ) : (
            <Table size="sm">
              <Thead><Tr><Th>Client</Th><Th>Portefeuille</Th><Th>Statut</Th><Th isNumeric>Devis</Th><Th isNumeric>Factures</Th><Th isNumeric>Facturé</Th><Th isNumeric>En attente</Th><Th /></Tr></Thead>
              <Tbody>
                {filtered.map((c) => {
                  const p = portfolioName(c.portfolioId);
                  return (
                    <Tr key={c.id} _hover={{ bg: 'blackAlpha.50' }} cursor="pointer" onClick={() => setSelected(c)}>
                      <Td>
                        <Text fontWeight="semibold">{c.company || c.name}</Text>
                        <Text fontSize="xs" color="gray.500">{c.company ? c.name : TYPES[c.type]}</Text>
                      </Td>
                      <Td onClick={(e) => e.stopPropagation()}>
                        <Menu>
                          <MenuButton as={Button} size="xs" variant="ghost" rightIcon={<FiChevronDown />}>
                            {p ? <Badge colorScheme={p.color || 'blue'}>{p.name}</Badge> : <Text as="span" color="gray.500">Attribuer</Text>}
                          </MenuButton>
                          <MenuList>
                            <MenuOptionGroup title="Portefeuille" type="radio" value={c.portfolioId || ''}>
                              <MenuItemOption value="" onClick={() => assignPortfolio(c, null)}>Aucun portefeuille</MenuItemOption>
                              {portfolios.map((x) => <MenuItemOption key={x.id} value={x.id} onClick={() => assignPortfolio(c, x.id)}>{x.name}</MenuItemOption>)}
                            </MenuOptionGroup>
                          </MenuList>
                        </Menu>
                      </Td>
                      <Td><Badge colorScheme={STATUS_COLORS[c.status]}>{STATUSES[c.status]}</Badge></Td>
                      <Td isNumeric>{c.stats.quotes}</Td>
                      <Td isNumeric>{c.stats.invoices}</Td>
                      <Td isNumeric>{eur(c.stats.invoicedTotal)}</Td>
                      <Td isNumeric color={c.stats.outstanding > 0 ? 'orange.500' : undefined}>{eur(c.stats.outstanding)}</Td>
                      <Td isNumeric>
                        <IconButton aria-label="Supprimer" size="sm" variant="ghost" colorScheme="red" icon={<FiTrash2 />} onClick={(e) => { e.stopPropagation(); removeClient(c); }} />
                      </Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
          )}
        </CardBody>
      </Card>
    </VStack>
  );

  const portfoliosSection = (
    <VStack align="stretch" spacing={4}>
      <HStack>
        <Button leftIcon={<FiPlus />} colorScheme="blue" onClick={() => { setEditingPortfolio(null); portfolioModal.onOpen(); }}>Nouveau portefeuille</Button>
      </HStack>
      <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} spacing={4}>
        {portfolios.map((p) => {
          const members = clients.filter((c) => c.portfolioId === p.id);
          const outstanding = members.reduce((sum, c) => sum + c.stats.outstanding, 0);
          return (
            <Card key={p.id} bg={cardBg} variant="outline" borderTopWidth="4px" borderTopColor={`${p.color || 'blue'}.400`} cursor="pointer" _hover={{ shadow: 'md' }} onClick={() => setOpenPortfolioId(p.id)}>
              <CardBody>
                <HStack justify="space-between" align="start">
                  <Box>
                    <Heading size="sm">{p.name}</Heading>
                    {p.ownerName && <Text fontSize="xs" color="gray.500">Responsable : {p.ownerName}</Text>}
                  </Box>
                  <HStack spacing={0} onClick={(e) => e.stopPropagation()}>
                    <IconButton aria-label="Modifier" size="sm" variant="ghost" icon={<FiEdit2 />} onClick={() => { setEditingPortfolio(p); portfolioModal.onOpen(); }} />
                    <IconButton aria-label="Supprimer" size="sm" variant="ghost" colorScheme="red" icon={<FiTrash2 />} onClick={() => removePortfolio(p)} />
                  </HStack>
                </HStack>
                {p.description && <Text fontSize="sm" color="gray.600" mt={2}>{p.description}</Text>}
                <HStack mt={3} spacing={4} fontSize="sm">
                  <Text><strong>{members.length}</strong> client(s)</Text>
                  <Text color={outstanding > 0 ? 'orange.500' : 'gray.500'}>{eur(outstanding)} en attente</Text>
                </HStack>
                <Button size="xs" variant="link" mt={3} onClick={(e) => { e.stopPropagation(); setOpenPortfolioId(p.id); }}>Fidélité et chiffre d'affaires</Button>
              </CardBody>
            </Card>
          );
        })}
        {portfolios.length === 0 && !loading && <Text color="gray.500">Aucun portefeuille pour le moment.</Text>}
      </SimpleGrid>
    </VStack>
  );

  return (
    <>
      <MyRBELayout title="Clients & documents" subtitle="Administration URBEX" icon={FiBriefcase}
        groups={[{ label: 'Gestion', items: NAV }]} active={section}
        onSelect={(id) => { setSection(id); setQuery(''); }}
        sidebarFooter={<Button as={RouterLink} to="/accueil/myrbe/gestion-financiere" size="sm" variant="link" color="whiteAlpha.800" minH="44px">Gestion financière</Button>}
      >
        {section === 'overview' ? overviewSection : section === 'documents' ? documentsSection : section === 'clients' ? clientsSection : portfoliosSection}
      </MyRBELayout>
      <PortfolioDetail
        portfolio={portfolios.find((p) => p.id === openPortfolioId) || null}
        clients={clients}
        documents={documents}
        onClose={() => setOpenPortfolioId(null)}
        onOpenClient={(c) => { setOpenPortfolioId(null); setSelected(c); }}
      />
<ClientDetail
        client={selected}
        portfolios={portfolios}
        onClose={() => setSelected(null)}
        onEdit={(c) => { setSelected(null); setEditingClient(c); clientModal.onOpen(); }}
        onNewDocument={(c, type) => { setSelected(null); openWizard({ client: c, type }); }}
        onStatusChange={async (d, code, done) => { await changeStatus(d, code, false); done(); }}
        onAssign={assignPortfolio}
      />
<ClientModal isOpen={clientModal.isOpen} onClose={clientModal.onClose} client={editingClient} portfolios={portfolios} onSaved={load} />
<PortfolioModal isOpen={portfolioModal.isOpen} onClose={portfolioModal.onClose} portfolio={portfolioModal.isOpen ? editingPortfolio : null} onSaved={load} />
<DevisWizard
        isOpen={wizard.open}
        onClose={() => setWizard((w) => ({ ...w, open: false }))}
        onSave={saveDocument}
        initialType={wizard.type}
        initialClient={wizard.client}
        editingDocument={wizard.doc}
        sourceQuote={wizard.sourceQuote}
        documents={documents}
      />
    </>
  );
}
