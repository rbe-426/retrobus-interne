import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, AlertIcon, Badge, Box, Button, Checkbox, FormControl, FormLabel, Heading,
  HStack, Input, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter,
  ModalHeader, ModalOverlay, Select, SimpleGrid, Spinner, Stack, Text, Textarea,
  VStack, useToast
} from '@chakra-ui/react';
import { QRCodeSVG } from 'qrcode.react';
import { Scanner } from '@yudiel/react-qr-scanner';
import { museumAPI } from '../../api/museum';

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const money = (value) => Number(value || 0).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const box = { bg: 'gray.800', p: 5, borderRadius: 'lg', borderWidth: '1px', borderColor: 'whiteAlpha.300' };
const inputStyle = { bg: 'gray.900', color: 'white', borderColor: 'whiteAlpha.400' };
const blankForm = (channel) => ({
  requestId: crypto.randomUUID(), channel, nom: '', email: '', telephone: '', dateReservation: today(),
  creneauSouhaite: new Date().toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }),
  motif: 'Visite libre', commentaire: '', visitors: [], promoCode: ''
});
const codeDefaults = { code: '', nom: '', type: 'percentage', value: 10, internal: false, allowedEmails: '', validFrom: '', validUntil: '', maxUses: '', actif: true };

function Steps({ labels, index }) {
  return <Stack direction={{ base: 'column', md: 'row' }} spacing={2} mt={4}>
    {labels.map((label, i) => <Text key={label} fontSize="sm" flex={1} color={i === index ? 'purple.200' : 'whiteAlpha.700'} fontWeight={i === index ? 'bold' : 'normal'} aria-current={i === index ? 'step' : undefined}>{i + 1}. {label}</Text>)}
  </Stack>;
}

function Field({ label, children }) {
  return <FormControl><FormLabel>{label}</FormLabel>{children}</FormControl>;
}

export default function MuseumTicketing() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'billetterie' ? 'billetterie' : 'station';
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [modal, setModal] = useState('');
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(null);
  const [returnToCheckIn, setReturnToCheckIn] = useState(false);
  const [quote, setQuote] = useState(null);
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState('');
  const [date, setDate] = useState(today);
  const [identity, setIdentity] = useState(false);
  const [documents, setDocuments] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [method, setMethod] = useState('CB');
  const [scan, setScan] = useState(false);
  const [codeForm, setCodeForm] = useState(codeDefaults);

  const load = useCallback(async () => {
    const sections = ['reservations', 'visitors', 'tickets', 'reductions', 'exonerations'];
    const results = await Promise.all(sections.map(section => museumAPI.workspace.list(section)));
    const codes = await museumAPI.ticketing.codes();
    const next = Object.fromEntries(sections.map((section, index) => [section, results[index].records]));
    setData({ ...next, codes: codes.records });
    return next;
  }, []);
  useEffect(() => {
    load().catch(err => { console.error('Museum ticketing load:', err); setError(err.message); });
  }, [load]);

  const action = async (callback) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try { await callback(); }
    catch (err) { console.error('Museum ticketing action:', err); setError(err.message); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const close = () => { if (!busyRef.current) { setModal(''); setScan(false); setError(''); } };
  const openReservation = (channel) => { setForm(blankForm(channel)); setReturnToCheckIn(false); setQuote(null); setStep(0); setError(''); setModal('reservation'); };
  const editReservation = (record, fromCheckIn = false) => {
    setForm({ ...blankForm(record.channel || 'reservation'), ...record, reservationId: record.id, visitors: (record.visitors || []).map(visitor => ({ ...visitor })), promoCode: record.pricing?.promo?.code || '' });
    setReturnToCheckIn(fromCheckIn); setQuote(null); setStep(0); setError(''); setModal('reservation');
  };
  const openCheckIn = (record = null) => {
    setSelected(record); setStep(record ? 1 : 0); setIdentity(false); setDocuments(false);
    setConfirmed(false); setMethod(record?.montantTotal === 0 ? 'Gratuit' : 'CB'); setError(''); setModal('checkin');
  };
  const remember = (record, visitor) => {
    setSelected(record);
    setData(current => ({
      ...current,
      reservations: [record, ...current.reservations.filter(item => item.id !== record.id)],
      visitors: visitor ? [visitor, ...current.visitors.filter(item => item.id !== visitor.id)] : current.visitors
    }));
  };
  const reserve = () => action(async () => {
    const { record } = form.reservationId
      ? await museumAPI.ticketing.updateReservation(form.reservationId, form)
      : await museumAPI.ticketing.reserve(form);
    remember(record);
    toast({ title: 'Réservation enregistrée sur le serveur', status: 'success' });
    if (form.channel === 'walkin' || returnToCheckIn) openCheckIn(record);
    else setModal('receipt');
  });
  const pay = () => action(async () => {
    const { record } = await museumAPI.ticketing.pay(selected.id, { method, confirmed, identityVerified: identity, documentsVerified: documents });
    remember(record);
    setStep(3);
  });
  const arrive = () => action(async () => {
    const { record, visitor } = await museumAPI.ticketing.arrive(selected.id, { identityVerified: identity, documentsVerified: documents });
    remember(record, visitor);
    toast({ title: 'Entrée enregistrée', status: 'success' });
    setModal('receipt');
  });
  const printReceipt = () => {
    const popup = window.open('', '_blank', 'width=800,height=850');
    if (!popup) { setError('Autorisez les fenêtres contextuelles pour imprimer le billet.'); return; }
    popup.opener = null;
    popup.document.title = 'Billet Le Musée';
    const pre = popup.document.createElement('pre');
    pre.style.cssText = 'font:16px sans-serif;white-space:pre-wrap;line-height:1.7;padding:30px';
    pre.textContent = [
      'LE MUSÉE — RétroBus Essonne', `Réservation : ${selected.id}`, `Responsable : ${selected.nom}`,
      `Visite : ${selected.dateReservation} à ${selected.creneauSouhaite}`,
      ...((selected.visitors || []).map(visitor => `${visitor.name} — ${visitor.ticketName} — ${money(visitor.amountCents / 100)}${visitor.benefit ? ` (${visitor.benefit})` : ''}`)),
      `${selected.nbPersonnes} personne(s)`, `Total : ${money(selected.montantTotal)}`,
      selected.pricing?.promo ? `Code : ${selected.pricing.promo.code} (-${money(selected.pricing.promo.discountCents / 100)})` : '',
      selected.paiementEffectue ? `Paiement confirmé${selected.payment ? ` : ${selected.payment.method} — ${selected.payment.at}` : ''}` : 'À payer — ce document ne vaut pas reçu de paiement.',
      selected.arrivedAt ? `Entrée validée : ${selected.arrivedAt}` : 'À présenter à l’accueil.'
    ].filter(Boolean).join('\n');
    popup.document.body.appendChild(pre);
    const qr = document.getElementById('museum-ticket-qr');
    if (qr) popup.document.body.appendChild(popup.document.importNode(qr, true));
    popup.focus();
    popup.print();
  };
  const errorAlert = error && <Alert status="error" color="gray.900"><AlertIcon />{error}</Alert>;
  if (!data) return <VStack align="stretch" py={6}>{errorAlert}{error ? <Button onClick={() => action(load)}>Réessayer</Button> : <Spinner />}</VStack>;

  const records = data.reservations;
  const filtered = records.filter(record => (!date || record.dateReservation === date) && (!search || [record.id, record.nom, record.email, record.telephone].some(value => String(value || '').toLowerCase().includes(search.toLowerCase()))));
  const paid = records.filter(record => record.paiementEffectue && (!date || (record.payment?.at ? record.payment.at.slice(0, 10) : record.dateReservation) === date));
  const visits = data.visitors.filter(visitor => !date || visitor.date === date || visitor.date === date.split('-').reverse().join('/'));
  const legacyVisits = visits.filter(visitor => !visitor.isFromReservation && !visitor.reservationId && visitor.paiementEffectue);
  const revenue = paid.reduce((sum, record) => sum + Number(record.montantTotal || 0), 0) + legacyVisits.reduce((sum, visitor) => sum + Number(visitor.montantPaye || 0), 0);
  const field = (key, label, type = 'text') => <Field label={label}><Input {...inputStyle} aria-label={label} type={type} value={form[key]} onChange={event => setForm({ ...form, [key]: event.target.value })} /></Field>;
  const updateVisitor = (index, patch) => setForm(current => ({ ...current, visitors: current.visitors.map((visitor, i) => i === index ? { ...visitor, ...patch } : visitor) }));

  return <VStack spacing={6} align="stretch" color="white">
    <HStack><Button variant="link" color="whiteAlpha.800" onClick={() => navigate('/lemusee')}>Le Musée</Button><Text>› Billetterie & accueil</Text></HStack>
    <Heading size="lg">Le Musée — {tab === 'billetterie' ? 'Billetterie' : 'Station d’accueil'}</Heading>
    <Stack direction={{ base: 'column', md: 'row' }} spacing={3}>
      <Button colorScheme="purple" variant={tab === 'billetterie' ? 'solid' : 'outline'} onClick={() => setParams({ tab: 'billetterie' })}>1. Billetterie</Button>
      <Button colorScheme="purple" variant={tab === 'station' ? 'solid' : 'outline'} onClick={() => setParams({ tab: 'station' })}>2. Station d’accueil</Button>
      <Button colorScheme="purple" variant="outline" onClick={() => navigate('/lemusee/tarification')}>3. Tarification</Button>
    </Stack>
    {!modal && errorAlert}
    <Stack direction={{ base: 'column', md: 'row' }}>
      <Input {...inputStyle} aria-label="Date des visites" type="date" value={date} onChange={event => setDate(event.target.value)} />
      <Button onClick={() => setDate('')}>Toutes les dates</Button>
      <Button isLoading={busy} onClick={() => action(load)}>Actualiser</Button>
    </Stack>
    {tab === 'billetterie' ? <>
      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
        <Box {...box}><Text>Entrées enregistrées</Text><Heading>{visits.reduce((sum, item) => sum + Number(item.nbPersonnes || 0), 0)}</Heading></Box>
        <Box {...box}><Text>Réservations réglées</Text><Heading>{paid.length}</Heading></Box>
        <Box {...box}><Text>Recettes confirmées</Text><Heading>{money(revenue)}</Heading></Box>
      </SimpleGrid>
      <Text fontSize="sm" color="whiteAlpha.700">Les recettes sont comptées à la date du paiement ; les anciens règlements sans date utilisent la date de visite. Aucune réservation non réglée n’est comptée dans les recettes.</Text>
      <Box {...box}><Heading size="md" mb={3}>Fréquentation</Heading>{visits.length ? visits.map(visitor => <HStack key={visitor.id} justify="space-between" py={2}><Text>{visitor.nom} — {visitor.heureArrivee}</Text><Badge>{visitor.nbPersonnes} personne(s)</Badge></HStack>) : <Text>Aucune entrée sur cette période.</Text>}</Box>
    </> : <>
      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={3}>
        <Button colorScheme="purple" onClick={() => openReservation('reservation')}>Nouvelle réservation</Button>
        <Button colorScheme="blue" onClick={() => openCheckIn()}>Accueillir / scanner un billet</Button>
        <Button colorScheme="green" onClick={() => openReservation('walkin')}>Vente sur place sans réservation</Button>
      </SimpleGrid>
      <Input {...inputStyle} placeholder="Nom, téléphone ou numéro de réservation" value={search} onChange={event => setSearch(event.target.value)} />
      <Heading size="md">Agenda des réservations</Heading>
      {!filtered.length && <Text>Aucune réservation correspondante.</Text>}
      {filtered.map(record => <Box {...box} key={record.id}>
        <Stack direction={{ base: 'column', md: 'row' }} justify="space-between">
          <Box><Text fontWeight="bold">{record.nom}</Text><Text>{record.dateReservation} · {record.creneauSouhaite} · {record.nbPersonnes} personne(s)</Text><Text>{money(record.montantTotal)}</Text></Box>
          <HStack wrap="wrap"><Badge colorScheme={record.paiementEffectue ? 'green' : 'orange'}>{record.paiementEffectue ? 'Réglé' : 'À payer'}</Badge>{record.arrivedAt && <Badge colorScheme="blue">Entrée validée</Badge>}<Button onClick={() => { setSelected(record); setModal('receipt'); }}>Billet / reçu</Button>{!record.paiementEffectue && !record.arrivedAt && <Button onClick={() => editReservation(record)}>Modifier</Button>}{!record.arrivedAt && <Button colorScheme="purple" onClick={() => openCheckIn(record)}>Accueillir</Button>}</HStack>
        </Stack>
      </Box>)}
    </>}
    <Button alignSelf="start" onClick={() => { setCodeForm(codeDefaults); setError(''); setModal('codes'); }}>Codes promotionnels et internes</Button>

    <Modal isOpen={Boolean(modal)} onClose={close} size={modal === 'receipt' ? 'xl' : 'full'} closeOnOverlayClick={!busy} closeOnEsc={!busy}>
      <ModalOverlay />
      <ModalContent bg="gray.900" color="white">
        <ModalHeader borderBottomWidth="1px" borderColor="whiteAlpha.300" pr={12}>
          {modal === 'reservation' ? 'Nouvelle réservation' : modal === 'checkin' ? 'Parcours de Check-in' : modal === 'receipt' ? 'Billet / reçu — Le Musée' : 'Codes promotionnels et internes'}
          {modal === 'reservation' && <Steps labels={['Informations générales', 'Visiteurs', 'Confirmation']} index={step} />}
          {modal === 'checkin' && <Steps labels={['Identification', 'Vérification', 'Application', 'Entrée']} index={step} />}
        </ModalHeader>
        <ModalCloseButton isDisabled={busy} />
        <ModalBody py={6} w="full" maxW="1100px" mx="auto">
          <VStack align="stretch" spacing={5}>
            {errorAlert}
            {modal === 'reservation' && form && <>
              {step === 0 && <>
                <Heading size="md">Informations de contact</Heading>
                {field('nom', 'Nom du responsable')}
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>{field('email', form.channel === 'walkin' ? 'Email (facultatif)' : 'Email', 'email')}{field('telephone', 'Téléphone', 'tel')}</SimpleGrid>
                <Heading size="md">Date et heure de visite</Heading>
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>{field('dateReservation', 'Date', 'date')}{field('creneauSouhaite', 'Heure', 'time')}</SimpleGrid>
                <Field label="Type de visite"><Select {...inputStyle} value={form.motif} onChange={event => setForm({ ...form, motif: event.target.value })}>{['Visite libre', 'Visite guidée', 'Groupe', 'Scolaire', 'Événement'].map(value => <option key={value}>{value}</option>)}</Select></Field>
                <Text>Canal : {form.channel === 'walkin' ? 'Vente sur place' : 'Réservation'}</Text>
                {field('promoCode', 'Code promotionnel / interne')}
                <Field label="Notes"><Textarea {...inputStyle} value={form.commentaire} onChange={event => setForm({ ...form, commentaire: event.target.value })} /></Field>
              </>}
              {step === 1 && <>
                <Heading size="md">Détail par personne</Heading>
                {!data.tickets.some(ticket => ticket.actif) && <Alert status="warning" color="gray.900"><AlertIcon />Ajoutez un tarif actif dans Tarification avant de réserver.</Alert>}
                {form.visitors.map((visitor, index) => <Box {...box} key={index}>
                  <HStack justify="space-between"><Heading size="sm">Visiteur {index + 1}</Heading><Button size="sm" colorScheme="red" onClick={() => setForm({ ...form, visitors: form.visitors.filter((_, i) => i !== index) })}>Retirer</Button></HStack>
                  <Stack spacing={3} mt={3}>
                    <Field label={`Nom du visiteur ${index + 1}`}><Input {...inputStyle} aria-label={`Nom du visiteur ${index + 1}`} value={visitor.name} onChange={event => updateVisitor(index, { name: event.target.value })} /></Field>
                    <Field label="Tarif"><Select {...inputStyle} aria-label={`Tarif du visiteur ${index + 1}`} value={visitor.ticketId} onChange={event => updateVisitor(index, { ticketId: event.target.value })}><option value="">Choisir</option>{data.tickets.filter(ticket => ticket.actif).map(ticket => <option key={ticket.id} value={ticket.id}>{ticket.nom} — {money(ticket.prix)}</option>)}</Select></Field>
                    <Field label="Réduction"><Select {...inputStyle} aria-label={`Réduction du visiteur ${index + 1}`} value={visitor.reductionId} onChange={event => updateVisitor(index, { reductionId: event.target.value, exonerationId: '' })}><option value="">Aucune</option>{data.reductions.filter(item => item.actif).map(item => <option key={item.id} value={item.id}>{item.nom} — {item.pourcentage}% — {item.justificatif}</option>)}</Select></Field>
                    <Field label="Exonération"><Select {...inputStyle} aria-label={`Exonération du visiteur ${index + 1}`} value={visitor.exonerationId} onChange={event => updateVisitor(index, { exonerationId: event.target.value, reductionId: '' })}><option value="">Aucune</option>{data.exonerations.filter(item => item.actif).map(item => <option key={item.id} value={item.id}>{item.nom} — {item.justificatif}</option>)}</Select></Field>
                    <Field label="Notes du visiteur"><Input {...inputStyle} value={visitor.notes} onChange={event => updateVisitor(index, { notes: event.target.value })} /></Field>
                  </Stack>
                </Box>)}
                <Button onClick={() => setForm({ ...form, visitors: [...form.visitors, { name: '', ticketId: '', reductionId: '', exonerationId: '', notes: '' }] })} isDisabled={form.visitors.length >= 200}>Ajouter un visiteur</Button>
              </>}
              {step === 2 && quote && <>
                <Heading size="md">Récapitulatif de la réservation</Heading>
                <Text>{form.nom} · {form.email} · {form.telephone}</Text><Text>{form.dateReservation} à {form.creneauSouhaite} — {form.motif}</Text>
                {quote.visitors.map((visitor, index) => <Box {...box} key={index}><Text>{visitor.name} — {visitor.ticketName}</Text><Text>{visitor.benefit} {money(visitor.amountCents / 100)}</Text>{visitor.justification && <Text color="orange.200">À vérifier : {visitor.justification}</Text>}</Box>)}
                {quote.promo && <Text>Code {quote.promo.code} : −{money(quote.promo.discountCents / 100)}</Text>}
                <Heading size="md">Total à payer : {money(quote.totalCents / 100)}</Heading>
                <Text>Le paiement sera confirmé séparément à l’accueil. Les tarifs seront vérifiés à nouveau lors de l’enregistrement.</Text>
              </>}
            </>}
            {modal === 'checkin' && <>
              {step === 0 && <>
                <Input {...inputStyle} placeholder="Nom, téléphone ou numéro de réservation" value={search} onChange={event => setSearch(event.target.value)} />
                <Button onClick={() => setScan(!scan)}>{scan ? 'Fermer la caméra' : 'Scanner le QR du billet'}</Button>
                {scan && <Box maxW="360px"><Scanner onScan={results => {
                  const raw = results[0]?.rawValue;
                  const record = records.find(item => item.id === raw);
                  if (!record) { setError('Aucune réservation ne correspond à ce QR code.'); return; }
                  if (record.arrivedAt) { setError('Entrée déjà validée pour ce billet.'); return; }
                  setScan(false); openCheckIn(record);
                }} onError={err => setError(`Caméra indisponible : ${err.message || err}`)} /></Box>}
                {records.filter(record => !record.arrivedAt && (!search || [record.id, record.nom, record.telephone, record.email].some(value => String(value || '').toLowerCase().includes(search.toLowerCase())))).map(record => <Button key={record.id} whiteSpace="normal" h="auto" p={3} onClick={() => openCheckIn(record)}>{record.nom} — {record.dateReservation} {record.creneauSouhaite} — {record.nbPersonnes} personne(s)</Button>)}
              </>}
              {step > 0 && selected && <>
                <Heading size="md">{selected.nom}</Heading><Text>{selected.dateReservation} à {selected.creneauSouhaite} · {selected.nbPersonnes} personne(s)</Text>
                {step === 1 && <>
                  <Text>{selected.email} · {selected.telephone}</Text><Text>{selected.commentaire}</Text>
                  {!selected.paiementEffectue && <Button onClick={() => editReservation(selected, true)}>Modifier les visiteurs, tarifs ou le code promo</Button>}
                  {(selected.visitors || []).map((visitor, index) => <Box {...box} key={index}><Text>{visitor.name} — {visitor.ticketName} {visitor.benefit}</Text><Text>{visitor.justification || 'Aucun justificatif particulier.'}</Text><Text>{visitor.notes}</Text></Box>)}
                  <Checkbox isChecked={identity} onChange={event => setIdentity(event.target.checked)}>Identité et nombre de visiteurs vérifiés</Checkbox>
                  <Checkbox isChecked={documents} onChange={event => setDocuments(event.target.checked)}>Justificatifs des réductions / exonérations vérifiés (ou non requis)</Checkbox>
                </>}
                {step === 2 && <>
                  <Heading size="md">Montant : {money(selected.montantTotal)}</Heading>
                  {!selected.paiementEffectue && <Button onClick={() => editReservation(selected, true)}>Appliquer / modifier un code promo</Button>}
                  {selected.paiementEffectue ? <Alert status="success" color="gray.900"><AlertIcon />Paiement déjà confirmé : aucun nouvel encaissement.</Alert> : <>
                    <Field label="Mode de paiement"><Select {...inputStyle} value={method} onChange={event => setMethod(event.target.value)}>{['CB', 'Espèces', 'Chèque', 'Virement', ...(Number(selected.montantTotal) === 0 ? ['Gratuit'] : [])].map(value => <option key={value}>{value}</option>)}</Select></Field>
                    <Text>Ce bouton enregistre un règlement reçu ; il ne déclenche aucun débit bancaire.</Text>
                    <Checkbox isChecked={confirmed} onChange={event => setConfirmed(event.target.checked)}>{Number(selected.montantTotal) === 0 ? 'Je confirme la gratuité' : 'Je confirme avoir reçu le règlement'}</Checkbox>
                  </>}
                </>}
                {step === 3 && <><Alert status="success" color="gray.900"><AlertIcon />Vérifications et paiement confirmés.</Alert><Text>Validez maintenant l’entrée effective des {selected.nbPersonnes} visiteurs.</Text></>}
              </>}
            </>}
            {modal === 'receipt' && selected && <>
              <Heading size="md">{selected.nom}</Heading><Text>{selected.dateReservation} à {selected.creneauSouhaite}</Text>
              <Text>{selected.nbPersonnes} personne(s) — {money(selected.montantTotal)}</Text>
              <Badge alignSelf="start" colorScheme={selected.paiementEffectue ? 'green' : 'orange'}>{selected.paiementEffectue ? 'Paiement confirmé' : 'À payer — réservation uniquement'}</Badge>
              {selected.payment && <Text>{selected.payment.method} · {new Date(selected.payment.at).toLocaleString('fr-FR')}</Text>}
              {selected.arrivedAt && <Text>Entrée validée le {new Date(selected.arrivedAt).toLocaleString('fr-FR')}</Text>}
              <Box bg="white" p={3} alignSelf="start"><QRCodeSVG id="museum-ticket-qr" value={selected.id} size={180} /></Box>
              <Text fontSize="xs" overflowWrap="anywhere">N° {selected.id}</Text>
              <Button onClick={printReceipt}>Imprimer / enregistrer en PDF</Button>
            </>}
            {modal === 'codes' && <>
              <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                {['code', 'nom', 'value', 'validFrom', 'validUntil', 'maxUses'].map(key => <Field key={key} label={{ code: 'Code', nom: 'Libellé', value: 'Valeur', validFrom: 'Valide du', validUntil: 'Valide jusqu’au', maxUses: 'Nombre maximal d’utilisations (vide : illimité)' }[key]}><Input {...inputStyle} type={key.startsWith('valid') ? 'date' : ['value', 'maxUses'].includes(key) ? 'number' : 'text'} value={codeForm[key]} onChange={event => setCodeForm({ ...codeForm, [key]: event.target.value })} /></Field>)}
              </SimpleGrid>
              <Select {...inputStyle} aria-label="Type de code" value={codeForm.type} onChange={event => setCodeForm({ ...codeForm, type: event.target.value })}><option value="percentage">Pourcentage</option><option value="fixed">Montant fixe en euros</option></Select>
              <Checkbox isChecked={codeForm.internal} onChange={event => setCodeForm({ ...codeForm, internal: event.target.checked })}>Code interne réservé à des agents</Checkbox>
              {codeForm.internal && <Field label="E-mails des agents autorisés, séparés par des virgules"><Input {...inputStyle} value={codeForm.allowedEmails} onChange={event => setCodeForm({ ...codeForm, allowedEmails: event.target.value })} /></Field>}
              <Text fontSize="sm">Le code s’applique après les réductions individuelles. Une utilisation est consommée à l’enregistrement de la réservation.</Text>
              <Button colorScheme="purple" isLoading={busy} onClick={() => action(async () => {
                const { record } = await museumAPI.ticketing.createCode(codeForm);
                setData(current => ({ ...current, codes: [record, ...current.codes] })); setCodeForm(codeDefaults);
              })}>Créer le code</Button>
              {data.codes.map(code => <Box {...box} key={code.id}><Stack direction={{ base: 'column', md: 'row' }} justify="space-between"><Text>{code.code} — {code.nom} · {code.value}{code.type === 'percentage' ? '%' : '€'} · {code.internal ? 'Interne' : 'Promo'} · {code.usedCount || 0}/{code.maxUses || '∞'} utilisations</Text><Button isDisabled={busy} onClick={() => action(async () => {
                const { record } = await museumAPI.ticketing.setCodeActive(code.id, !code.actif);
                setData(current => ({ ...current, codes: current.codes.map(item => item.id === record.id ? record : item) }));
              })}>{code.actif ? 'Désactiver' : 'Activer'}</Button></Stack></Box>)}
            </>}
          </VStack>
        </ModalBody>
        <ModalFooter borderTopWidth="1px" borderColor="whiteAlpha.300" gap={3} flexWrap="wrap">
          <Button isDisabled={busy} onClick={close}>Fermer</Button>
          {['reservation', 'checkin'].includes(modal) && step > 0 && !(modal === 'checkin' && step === 3) && <Button isDisabled={busy} onClick={() => setStep(step - 1)}>Retour</Button>}
          {modal === 'reservation' && step < 2 && <Button colorScheme="purple" isLoading={busy} isDisabled={step === 0 ? !form.nom.trim() || !form.dateReservation || !form.creneauSouhaite || (form.channel !== 'walkin' && !form.email.trim()) : !form.visitors.length} onClick={() => step === 0 ? setStep(1) : action(async () => { setQuote(await museumAPI.ticketing.quote(form)); setStep(2); })}>Suivant</Button>}
          {modal === 'reservation' && step === 2 && <Button colorScheme="green" isLoading={busy} onClick={reserve}>Confirmer la réservation</Button>}
          {modal === 'checkin' && step === 1 && <Button colorScheme="purple" isDisabled={!identity || !documents} onClick={() => setStep(2)}>Suivant</Button>}
          {modal === 'checkin' && step === 2 && <Button colorScheme="green" isLoading={busy} isDisabled={!selected.paiementEffectue && !confirmed} onClick={() => selected.paiementEffectue ? setStep(3) : pay()}>{selected.paiementEffectue ? 'Passer à l’entrée' : 'Confirmer le paiement'}</Button>}
          {modal === 'checkin' && step === 3 && <Button colorScheme="green" isLoading={busy} onClick={arrive}>Valider l’entrée</Button>}
        </ModalFooter>
      </ModalContent>
    </Modal>
  </VStack>;
}
