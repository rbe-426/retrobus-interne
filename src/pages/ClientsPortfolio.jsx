import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Container, Heading, Text, HStack, VStack, Button, Input, Select, Textarea, Badge, SimpleGrid,
  Card, CardBody, FormControl, FormLabel, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody,
  ModalFooter, ModalCloseButton, Table, Thead, Tbody, Tr, Th, Td, IconButton, Stat, StatLabel, StatNumber,
  Spinner, Tag, TagLabel, useDisclosure, useToast, useColorModeValue, InputGroup, InputLeftElement, Divider, Tooltip
} from '@chakra-ui/react';
import { FiPlus, FiSearch, FiTrash2, FiDownload, FiFileText, FiFolder, FiEdit2, FiArrowLeft } from 'react-icons/fi';
import { Link as RouterLink } from 'react-router-dom';
import { fetchWithCSRF } from '../lib/csrfClient.js';
import DevisWizard from '../components/Finance/DevisWizard.jsx';

const TYPES = {
  ENTREPRISE: 'Entreprise', COLLECTIVITE: 'Collectivité', ASSOCIATION: 'Association',
  PARTICULIER: 'Particulier', PRODUCTION: 'Production', AUTRE: 'Autre'
};
const STATUSES = { PROSPECT: 'Prospect', ACTIVE: 'Actif', INACTIVE: 'Inactif' };
const STATUS_COLORS = { PROSPECT: 'orange', ACTIVE: 'green', INACTIVE: 'gray' };
const PORTFOLIO_COLORS = ['blue', 'green', 'purple', 'orange', 'red', 'teal', 'pink', 'cyan'];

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
                    <Td>{d.type === 'INVOICE' ? d.invoiceStatus : d.quoteStatus}</Td>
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
  const [wizard, setWizard] = useState({ open: false, client: null, type: 'QUOTE' });
  const clientModal = useDisclosure();
  const portfolioModal = useDisclosure();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, p] = await Promise.all([api('/api/finance/clients'), api('/api/finance/portfolios')]);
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
      quoteStatus: doc.type === 'QUOTE' ? 'DRAFT' : null,
      invoiceStatus: doc.type === 'INVOICE' ? 'DRAFT' : null,
      eventId: doc.eventId || null,
      memberId: doc.memberId || null,
      destinataireName: doc.clientName || null,
      destinataireAdresse: doc.clientAddress || null,
      destinataireSociete: doc.clientCompany || null,
      destinataireContacts: doc.clientContacts || null,
      clientId: doc.clientId || null,
      notes: doc.notes || null,
      amountPaid: 0,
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
    const saved = await api('/api/finance/documents', { method: 'POST', body: JSON.stringify(payload) });
    toast({ status: 'success', title: `${doc.type === 'QUOTE' ? 'Devis' : 'Facture'} créé(e)`, description: `${saved.number} - ${saved.title}` });
    load();
  };

  const portfolioName = (id) => portfolios.find((p) => p.id === id);

  return (
    <Container maxW="7xl" py={6}>
      <HStack mb={4} justify="space-between" wrap="wrap" gap={2}>
        <HStack>
          <IconButton as={RouterLink} to="/accueil/myrbe" aria-label="Retour" icon={<FiArrowLeft />} variant="ghost" />
          <Heading size="lg">Clients & portefeuilles</Heading>
        </HStack>
        <HStack wrap="wrap">
          <Tooltip label="Crée les fiches clients à partir des devis et factures existants (sans doublons)">
            <Button leftIcon={<FiDownload />} variant="outline" onClick={importExisting}>Importer depuis les documents</Button>
          </Tooltip>
          <Button leftIcon={<FiPlus />} colorScheme="blue" onClick={() => { setEditingClient(null); clientModal.onOpen(); }}>Nouveau client</Button>
        </HStack>
      </HStack>

      <Card bg={cardBg} mb={4}>
        <CardBody>
          <HStack justify="space-between" mb={3}>
            <Heading size="sm">Portefeuilles</Heading>
            <Button size="sm" leftIcon={<FiPlus />} onClick={() => { setEditingPortfolio(null); portfolioModal.onOpen(); }}>Nouveau portefeuille</Button>
          </HStack>
          <HStack wrap="wrap" spacing={2}>
            <Tag size="lg" cursor="pointer" colorScheme={portfolioFilter === '' ? 'blue' : 'gray'} onClick={() => setPortfolioFilter('')}><TagLabel>Tous ({clients.length})</TagLabel></Tag>
            {portfolios.map((p) => (
              <Tag key={p.id} size="lg" colorScheme={p.color || 'blue'} variant={portfolioFilter === p.id ? 'solid' : 'subtle'} cursor="pointer" onClick={() => setPortfolioFilter(p.id)}>
                <TagLabel>{p.name} ({clients.filter((c) => c.portfolioId === p.id).length})</TagLabel>
                <IconButton aria-label="Modifier" size="xs" variant="unstyled" display="inline-flex" icon={<FiEdit2 />} onClick={(e) => { e.stopPropagation(); setEditingPortfolio(p); portfolioModal.onOpen(); }} />
                <IconButton aria-label="Supprimer" size="xs" variant="unstyled" display="inline-flex" icon={<FiTrash2 />} onClick={(e) => { e.stopPropagation(); removePortfolio(p); }} />
              </Tag>
            ))}
            <Tag size="lg" cursor="pointer" colorScheme={portfolioFilter === '__none__' ? 'blue' : 'gray'} onClick={() => setPortfolioFilter('__none__')}><TagLabel>Sans portefeuille</TagLabel></Tag>
          </HStack>
        </CardBody>
      </Card>

      <HStack mb={4} wrap="wrap" spacing={3}>
        <InputGroup maxW="320px">
          <InputLeftElement pointerEvents="none"><FiSearch /></InputLeftElement>
          <Input placeholder="Rechercher un client…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </InputGroup>
        <Select maxW="180px" placeholder="Tous statuts" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select maxW="200px" placeholder="Tous types" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </HStack>

      <Card bg={cardBg}>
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

      <ClientDetail
        client={selected}
        portfolios={portfolios}
        onClose={() => setSelected(null)}
        onEdit={(c) => { setEditingClient(c); clientModal.onOpen(); }}
        onNewDocument={(c, type) => { setSelected(null); setWizard({ open: true, client: c, type }); }}
      />
      <ClientModal isOpen={clientModal.isOpen} onClose={clientModal.onClose} client={editingClient} portfolios={portfolios} onSaved={load} />
      <PortfolioModal isOpen={portfolioModal.isOpen} onClose={portfolioModal.onClose} portfolio={editingPortfolio} onSaved={load} />
      <DevisWizard
        isOpen={wizard.open}
        onClose={() => setWizard((w) => ({ ...w, open: false }))}
        onSave={saveDocument}
        initialType={wizard.type}
        initialClient={wizard.client}
        documents={[]}
      />
    </Container>
  );
}
