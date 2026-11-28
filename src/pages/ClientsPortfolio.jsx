import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Container, Heading, Text, HStack, VStack, Button, Input, Select, Textarea, Badge, SimpleGrid,
  Card, CardBody, FormControl, FormLabel, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody,
  ModalFooter, ModalCloseButton, Flex, Icon, Drawer, DrawerOverlay, DrawerContent, DrawerBody, Table, Thead, Tbody, Tr, Th, Td, IconButton, Stat, StatLabel, StatNumber,
  Spinner, Tag, TagLabel, useDisclosure, useToast, useColorModeValue, InputGroup, InputLeftElement, Divider, Tooltip
} from '@chakra-ui/react';
import { FiPlus, FiSearch, FiTrash2, FiDownload, FiFileText, FiFolder, FiEdit2, FiMenu, FiBriefcase, FiUsers, FiLayers } from 'react-icons/fi';
import { Link as RouterLink } from 'react-router-dom';
import { fetchWithCSRF } from '../lib/csrfClient.js';
import DevisWizard from '../components/Finance/DevisWizard.jsx';
import { getStatusMeta } from '../lib/financeStatuses.js';

const TYPES = {
  ENTREPRISE: 'Entreprise', COLLECTIVITE: 'Collectivité', ASSOCIATION: 'Association',
  PARTICULIER: 'Particulier', PRODUCTION: 'Production', AUTRE: 'Autre'
};
const STATUSES = { PROSPECT: 'Prospect', ACTIVE: 'Actif', INACTIVE: 'Inactif' };
const STATUS_COLORS = { PROSPECT: 'orange', ACTIVE: 'green', INACTIVE: 'gray' };
const PORTFOLIO_COLORS = ['blue', 'green', 'purple', 'orange', 'red', 'teal', 'pink', 'cyan'];

const NAV = [
  { id: 'documents', label: 'Devis & factures', description: 'Tous les documents', icon: FiFileText },
  { id: 'clients', label: 'Clients', description: 'Fiches et suivi', icon: FiUsers },
  { id: 'portfolios', label: 'Portefeuilles', description: 'Regroupements de clients', icon: FiLayers }
];

const eur = (n) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');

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

function ClientDetail({ client, portfolios, onClose, onEdit, onNewDocument }) {
  const [docs, setDocs] = useState(null);
  useEffect(() => {
    if (!client) return;
    setDocs(null);
    api(`/api/finance/clients/${client.id}/documents`).then(setDocs).catch(() => setDocs([]));
  }, [client]);
  if (!client) return null;
  const s = client.stats;
  const portfolio = portfolios.find((p) => p.id === client.portfolioId);
  return (
    <Modal isOpen onClose={onClose} size="4xl" scrollBehavior="inside">
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>
          {client.company || client.name}
          <HStack mt={1} spacing={2}>
            <Badge>{TYPES[client.type] || client.type}</Badge>
            <Badge colorScheme={STATUS_COLORS[client.status]}>{STATUSES[client.status]}</Badge>
            {portfolio && <Badge colorScheme={portfolio.color || 'blue'}>{portfolio.name}</Badge>}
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
          <VStack align="stretch" spacing={1} mb={4} fontSize="sm">
            {client.address && <Text whiteSpace="pre-line">{client.address}</Text>}
            {(client.email || client.phone) && <Text>{[client.email, client.phone].filter(Boolean).join(' · ')}</Text>}
            {(client.siret || client.vatNumber) && <Text color="gray.500">{[client.siret && `SIRET ${client.siret}`, client.vatNumber && `TVA ${client.vatNumber}`].filter(Boolean).join(' · ')}</Text>}
            {(client.contacts || []).map((c, i) => (
              <Text key={i}>👤 {[c.name, c.role, c.email, c.phone].filter(Boolean).join(' · ')}</Text>
            ))}
            {client.notes && <Text color="gray.500" whiteSpace="pre-line">{client.notes}</Text>}
          </VStack>
          <Heading size="sm" mb={2}>Documents</Heading>
          {docs === null ? <Spinner /> : docs.length === 0 ? <Text color="gray.500" fontSize="sm">Aucun document pour ce client.</Text> : (
            <Table size="sm">
              <Thead><Tr><Th>N°</Th><Th>Objet</Th><Th>Date</Th><Th isNumeric>Montant</Th><Th>Statut</Th></Tr></Thead>
              <Tbody>
                {docs.map((d) => (
                  <Tr key={d.id}>
                    <Td><Badge colorScheme={d.type === 'INVOICE' ? 'purple' : 'blue'} mr={2}>{d.type === 'INVOICE' ? 'Facture' : 'Devis'}</Badge>{d.number}</Td>
                    <Td>{d.title}</Td>
                    <Td>{fmtDate(d.date)}</Td>
                    <Td isNumeric>{eur(d.amount)}</Td>
                    <Td><Badge colorScheme={getStatusMeta(d).color} variant="subtle">{getStatusMeta(d).label}</Badge></Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
          <Text fontSize="xs" color="gray.500" mt={2}>L'édition, l'envoi et le suivi d'un document existant se font depuis la gestion financière.</Text>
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
  const [section, setSection] = useState('documents');
  const [documents, setDocuments] = useState([]);
  const [docTypeFilter, setDocTypeFilter] = useState('');
  const [docClientFilter, setDocClientFilter] = useState('');
  const navDrawer = useDisclosure();
  const clientModal = useDisclosure();
  const portfolioModal = useDisclosure();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, p, d] = await Promise.all([api('/api/finance/clients'), api('/api/finance/portfolios'), api('/api/finance/documents')]);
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

  const portfolioName = (id) => portfolios.find((p) => p.id === id);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((d) => {
      if (docTypeFilter && d.type !== docTypeFilter) return false;
      if (docClientFilter === '__none__' ? d.clientId : docClientFilter && d.clientId !== docClientFilter) return false;
      if (!q) return true;
      return [d.number, d.title, d.destinataireName, d.destinataireSociete].some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [documents, query, docTypeFilter, docClientFilter]);

  const openWizard = (patch) => setWizard({ open: true, client: null, type: 'QUOTE', doc: null, ...patch });
  const current = NAV.find((n) => n.id === section);

  const nav = (
    <VStack align="stretch" spacing={0} h="full">
      <Box px={5} py={5} borderBottomWidth="1px" borderColor="whiteAlpha.300">
        <HStack spacing={3}>
          <Flex w="36px" h="36px" align="center" justify="center" bg="rbe.500" color="white" borderRadius="md"><Icon as={FiBriefcase} boxSize={5} /></Flex>
          <Box minW={0}><Heading size="sm" color="white">Clients & documents</Heading><Text fontSize="xs" color="whiteAlpha.700">Administration URBEX</Text></Box>
        </HStack>
      </Box>
      <VStack align="stretch" spacing={1} px={3} py={5} flex={1}>
        {NAV.map((item) => {
          const active = item.id === section;
          return (
            <Button key={item.id} variant="ghost" justifyContent="flex-start" minH="46px" px={3}
              color={active ? 'white' : 'whiteAlpha.800'} bg={active ? 'rbe.500' : 'transparent'}
              borderLeft="3px solid" borderLeftColor={active ? 'white' : 'transparent'} borderRadius="md"
              _hover={{ bg: active ? 'rbe.600' : 'whiteAlpha.200', color: 'white' }}
              onClick={() => { setSection(item.id); setQuery(''); navDrawer.onClose(); }}>
              <HStack spacing={3} w="full" minW={0}>
                <Icon as={item.icon} boxSize={4} flexShrink={0} />
                <Box textAlign="left" minW={0}>
                  <Text fontSize="sm" fontWeight={active ? '700' : '600'} noOfLines={1}>{item.label}</Text>
                  <Text fontSize="xs" color={active ? 'whiteAlpha.800' : 'whiteAlpha.600'} noOfLines={1}>{item.description}</Text>
                </Box>
              </HStack>
            </Button>
          );
        })}
      </VStack>
      <Box px={5} py={4} borderTopWidth="1px" borderColor="whiteAlpha.300">
        <Button as={RouterLink} to="/accueil/myrbe/gestion-financiere" size="xs" variant="link" color="whiteAlpha.700">← Gestion financière</Button>
      </Box>
    </VStack>
  );

  const searchBox = (placeholder) => (
    <InputGroup maxW="320px">
      <InputLeftElement pointerEvents="none"><FiSearch /></InputLeftElement>
      <Input bg={cardBg} placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
    </InputGroup>
  );

  const documentsSection = (
    <VStack align="stretch" spacing={4}>
      <HStack wrap="wrap" spacing={3}>
        {searchBox('Rechercher un devis ou une facture…')}
        <Select maxW="180px" bg={cardBg} placeholder="Devis et factures" value={docTypeFilter} onChange={(e) => setDocTypeFilter(e.target.value)}>
          <option value="QUOTE">Devis</option>
          <option value="INVOICE">Factures</option>
        </Select>
        <Select maxW="240px" bg={cardBg} placeholder="Tous les clients" value={docClientFilter} onChange={(e) => setDocClientFilter(e.target.value)}>
          <option value="__none__">Sans fiche client</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.company || c.name}</option>)}
        </Select>
        <Button leftIcon={<FiPlus />} colorScheme="blue" variant="outline" onClick={() => openWizard({ type: 'QUOTE' })}>Nouveau devis</Button>
        <Button leftIcon={<FiPlus />} colorScheme="purple" onClick={() => openWizard({ type: 'INVOICE' })}>Nouvelle facture</Button>
      </HStack>
      <Card bg={cardBg} variant="outline">
        <CardBody overflowX="auto">
          {loading ? <Spinner /> : filteredDocs.length === 0 ? (
            <Text color="gray.500" py={6} textAlign="center">Aucun document.</Text>
          ) : (
            <Table size="sm">
              <Thead><Tr><Th>N°</Th><Th>Objet</Th><Th>Client</Th><Th>Date</Th><Th isNumeric>Montant</Th><Th>Statut</Th></Tr></Thead>
              <Tbody>
                {filteredDocs.map((d) => (
                  <Tr key={d.id} cursor="pointer" _hover={{ bg: 'blackAlpha.50' }} onClick={() => openWizard({ doc: d, type: d.type })}>
                    <Td><Badge colorScheme={d.type === 'INVOICE' ? 'purple' : 'blue'} mr={2}>{d.type === 'INVOICE' ? 'Facture' : 'Devis'}</Badge>{d.number}</Td>
                    <Td maxW="280px"><Text noOfLines={1}>{d.title}</Text></Td>
                    <Td>{d.destinataireSociete || d.destinataireName || '—'}{!d.clientId && <Tooltip label="Pas de fiche client : utilisez « Importer »"><Badge ml={2} colorScheme="orange">libre</Badge></Tooltip>}</Td>
                    <Td>{fmtDate(d.date)}</Td>
                    <Td isNumeric>{eur(d.amount)}</Td>
                    <Td><Badge colorScheme={getStatusMeta(d).color} variant="subtle">{getStatusMeta(d).label}</Badge></Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          )}
        </CardBody>
      </Card>
      <Text fontSize="xs" color="gray.500">Le suivi (statuts, paiements, envoi) reste disponible dans la gestion financière.</Text>
    </VStack>
  );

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
        <Button leftIcon={<FiPlus />} colorScheme="blue" onClick={() => { setEditingClient(null); clientModal.onOpen(); }}>Nouveau client</Button>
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
                      <Td>{p ? <Badge colorScheme={p.color || 'blue'}>{p.name}</Badge> : '—'}</Td>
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
            <Card key={p.id} bg={cardBg} variant="outline" borderTopWidth="4px" borderTopColor={`${p.color || 'blue'}.400`}>
              <CardBody>
                <HStack justify="space-between" align="start">
                  <Box>
                    <Heading size="sm">{p.name}</Heading>
                    {p.ownerName && <Text fontSize="xs" color="gray.500">Responsable : {p.ownerName}</Text>}
                  </Box>
                  <HStack spacing={0}>
                    <IconButton aria-label="Modifier" size="sm" variant="ghost" icon={<FiEdit2 />} onClick={() => { setEditingPortfolio(p); portfolioModal.onOpen(); }} />
                    <IconButton aria-label="Supprimer" size="sm" variant="ghost" colorScheme="red" icon={<FiTrash2 />} onClick={() => removePortfolio(p)} />
                  </HStack>
                </HStack>
                {p.description && <Text fontSize="sm" color="gray.600" mt={2}>{p.description}</Text>}
                <HStack mt={3} spacing={4} fontSize="sm">
                  <Text><strong>{members.length}</strong> client(s)</Text>
                  <Text color={outstanding > 0 ? 'orange.500' : 'gray.500'}>{eur(outstanding)} en attente</Text>
                </HStack>
                <Button size="xs" variant="link" mt={3} onClick={() => { setPortfolioFilter(p.id); setSection('clients'); }}>Voir les clients</Button>
              </CardBody>
            </Card>
          );
        })}
        {portfolios.length === 0 && !loading && <Text color="gray.500">Aucun portefeuille pour le moment.</Text>}
      </SimpleGrid>
    </VStack>
  );

  return (
    <Flex minH="calc(100vh - 80px)" bg="gray.50" align="stretch">
      <Box display={{ base: 'none', lg: 'block' }} w="280px" flexShrink={0} bg="gray.900" position="sticky" top={0} h="calc(100vh - 80px)">{nav}</Box>
      <Drawer isOpen={navDrawer.isOpen} placement="left" onClose={navDrawer.onClose} size="xs">
        <DrawerOverlay /><DrawerContent bg="gray.900"><DrawerBody p={0}>{nav}</DrawerBody></DrawerContent>
      </Drawer>
      <Box flex={1} minW={0}>
        <Flex minH="72px" px={{ base: 4, md: 6 }} bg="white" borderBottomWidth="1px" borderColor="gray.200" align="center" gap={3}>
          <IconButton display={{ base: 'inline-flex', lg: 'none' }} icon={<FiMenu />} aria-label="Ouvrir la navigation" variant="outline" color="rbe.600" borderColor="rbe.300" onClick={navDrawer.onOpen} />
          <Box minW={0}>
            <Text fontSize="xs" fontWeight="700" color="rbe.600" textTransform="uppercase">Clients & documents</Text>
            <Heading size="md" noOfLines={1}>{current?.label}</Heading>
          </Box>
        </Flex>
        <Box p={{ base: 4, md: 6 }} maxW="1440px">
          {section === 'documents' ? documentsSection : section === 'clients' ? clientsSection : portfoliosSection}
        </Box>
      </Box>

      <ClientDetail
        client={selected}
        portfolios={portfolios}
        onClose={() => setSelected(null)}
        onEdit={(c) => { setEditingClient(c); clientModal.onOpen(); }}
        onNewDocument={(c, type) => { setSelected(null); openWizard({ client: c, type }); }}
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
        documents={documents}
      />
    </Flex>
  );
}
