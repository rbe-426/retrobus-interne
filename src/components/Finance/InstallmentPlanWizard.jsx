import { useEffect, useState } from 'react';
import {
  Alert, AlertIcon, Box, Button, FormControl, FormHelperText, FormLabel, Grid, HStack, Input,
  Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, Select,
  SimpleGrid, Step, StepIndicator, StepNumber, StepSeparator, StepStatus, StepTitle, Stepper,
  Table, Tbody, Td, Text, Textarea, Th, Thead, Tr, VStack, useToast,
} from '@chakra-ui/react';
import { FiChevronLeft, FiChevronRight, FiPrinter, FiSave } from 'react-icons/fi';
import { fetchWithCSRF } from '../../lib/csrfClient.js';
import { preloadQuoteLogos, printHtml, toPreviewDocument } from '../../lib/quoteTemplate.js';
import { monthlyInstallments, normalizeInstallmentPlan, renderInstallmentPlan } from '../../lib/installmentTemplate.js';

const emptyPlan = () => ({
  version: 1, reference: `ECH-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
  date: new Date().toISOString().slice(0, 10), debtor: 'Association RétroBus Essonne', debtorDetails: '',
  creditor: '', creditorDetails: '', purpose: '', totalAmount: '', payment: '', conditions: '', installments: [],
});

export default function InstallmentPlanWizard({ operation = null, onClose, onSaved }) {
  const [plan, setPlan] = useState(() => operation?.paymentPlan ? structuredClone(operation.paymentPlan) : emptyPlan());
  const [step, setStep] = useState(0);
  const [count, setCount] = useState(operation?.paymentPlan?.installments.length || 3);
  const [firstDate, setFirstDate] = useState(operation?.paymentPlan?.installments[0].date || new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [logosReady, setLogosReady] = useState(false);
  const [clients, setClients] = useState([]);
  const [clientId, setClientId] = useState(operation?.clientId || '');
  const toast = useToast();
  const locked = Number(operation?.paymentsCount || 0) > 0;

  useEffect(() => {
    let active = true;
    fetchWithCSRF('/api/finance/clients')
      .then(response => (response.ok ? response.json() : []))
      .then(list => { if (active && Array.isArray(list)) setClients(list); })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    preloadQuoteLogos().then(logos => {
      if (!active) return;
      if (logos.some(logo => !logo)) setError('Les logos du devis n’ont pas pu être chargés. Fermez puis rouvrez le formulaire pour réessayer.');
      else setLogosReady(true);
    });
    return () => { active = false; };
  }, []);

  const html = renderInstallmentPlan(plan);
  const change = name => event => setPlan(current => ({ ...current, [name]: event.target.value }));
  const generate = () => {
    try {
      const installments = monthlyInstallments(plan.totalAmount, count, firstDate);
      setPlan(current => ({ ...current, installments }));
      setError('');
    } catch (e) { setError(e.message); }
  };
  const changeRow = (index, key, value) => {
    if (index === 0 && key === 'date') setFirstDate(value);
    setPlan(current => ({
      ...current, installments: current.installments.map((row, i) => i === index ? { ...row, [key]: value } : row),
    }));
  };
  const validate = () => {
    try {
      const normalized = normalizeInstallmentPlan(plan);
      if (Number(count) !== normalized.installments.length || firstDate !== normalized.installments[0].date) {
        throw new Error('Le nombre ou la première date a changé : répartissez à nouveau les mensualités avant de valider.');
      }
      setError('');
      return normalized;
    } catch (e) { setError(e.message); return null; }
  };
  const save = async () => {
    const normalized = validate();
    if (!normalized || !logosReady) return;
    setSaving(true);
    try {
      const response = await fetchWithCSRF(`/api/finance/scheduled-operations${operation ? `/${operation.id}` : ''}`, {
        method: operation ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentPlan: normalized, clientId: clientId || null }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Enregistrement impossible.');
      toast({ status: 'success', title: 'Échéancier enregistré' });
      onSaved(data);
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };
  const input = (name, label, { multiline = false, ...props } = {}) => (
    <FormControl>
      <FormLabel htmlFor={`plan-${name}`}>{label}</FormLabel>
      {multiline
        ? <Textarea id={`plan-${name}`} value={plan[name]} onChange={change(name)} {...props} />
        : <Input id={`plan-${name}`} value={plan[name]} onChange={change(name)} {...props} />}
    </FormControl>
  );
  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} size="full" scrollBehavior="inside" closeOnOverlayClick={false}>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{operation ? 'Modifier l’échéancier' : 'Nouvel échéancier'}</ModalHeader>
        <ModalCloseButton isDisabled={saving} />
        <ModalBody>
          <Stepper index={step} size="sm" mb={6}>
            {['Document et parties', 'Dates et montants', 'Conditions et validation'].map(title => (
              <Step key={title}><StepIndicator><StepStatus complete={<StepNumber />} incomplete={<StepNumber />} active={<StepNumber />} /></StepIndicator><Box><StepTitle>{title}</StepTitle></Box><StepSeparator /></Step>
            ))}
          </Stepper>
          {error && <Alert status="error" mb={4}><AlertIcon />{error}</Alert>}
          <Grid templateColumns={{ base: '1fr', xl: 'minmax(0,1fr) minmax(0,1fr)' }} gap={6}>
            <VStack as="fieldset" disabled={saving} minW={0} align="stretch" spacing={5} border={0} p={0}>
              {step === 0 && <>
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                  {input('reference', 'Référence')}
                  {input('date', 'Date du document', { type: 'date' })}
                  {input('debtor', 'Débiteur — doit payer')}
                  {input('creditor', 'Créancier — reçoit les paiements')}
                  {input('debtorDetails', 'Coordonnées du débiteur', { multiline: true })}
                  {input('creditorDetails', 'Coordonnées du créancier', { multiline: true })}
                </SimpleGrid>
                {input('purpose', 'Origine de la somme due / objet', { multiline: true })}
                <FormControl>
                  <FormLabel htmlFor="plan-client">Client débiteur (facultatif)</FormLabel>
                  <Select id="plan-client" placeholder="Aucun : échéancier interne" value={clientId} onChange={e => setClientId(e.target.value)}>
                    {clients.map(client => <option key={client.id} value={client.id}>{client.company || client.name}</option>)}
                  </Select>
                  <FormHelperText>Si un client est choisi, il retrouve cet échéancier et ses règlements dans son Compte RBE.</FormHelperText>
                </FormControl>
              </>}
              {step === 1 && <>
                {locked && <Alert status="info"><AlertIcon />Des paiements sont enregistrés : les dates et montants sont verrouillés. Les conditions et coordonnées restent modifiables.</Alert>}
                <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                  {input('totalAmount', 'Somme due (€)', { type: 'number', min: '0.01', step: '0.01', isDisabled: locked })}
                  <FormControl><FormLabel htmlFor="plan-count">Nombre de mensualités</FormLabel><Input id="plan-count" type="number" min={1} step={1} value={count} isDisabled={locked} onChange={e => setCount(e.target.value)} /></FormControl>
                  <FormControl><FormLabel htmlFor="plan-start">Première échéance</FormLabel><Input id="plan-start" type="date" value={firstDate} isDisabled={locked} onChange={e => setFirstDate(e.target.value)} /></FormControl>
                </SimpleGrid>
                <Button onClick={generate} isDisabled={locked}>Répartir en mensualités</Button>
                <Text fontSize="sm" color="gray.500">La répartition remplace les lignes ci-dessous. Vous pouvez ensuite ajuster chaque date et montant ; leur total doit rester égal à la somme due.</Text>
                <Box overflowX="auto"><Table size="sm"><Thead><Tr><Th>N°</Th><Th>Date</Th><Th>Montant (€)</Th></Tr></Thead><Tbody>
                  {plan.installments.map((row, index) => <Tr key={index}><Td>{index + 1}</Td><Td><Input minW="150px" type="date" aria-label={`Date échéance ${index + 1}`} value={row.date} isDisabled={locked} onChange={e => changeRow(index, 'date', e.target.value)} /></Td><Td><Input minW="100px" type="number" min="0.01" step="0.01" aria-label={`Montant échéance ${index + 1}`} value={row.amount} isDisabled={locked} onChange={e => changeRow(index, 'amount', e.target.value)} /></Td></Tr>)}
                </Tbody></Table></Box>
              </>}
              {step === 2 && <>
                {input('payment', 'Modalités de paiement', { multiline: true, rows: 4, placeholder: 'Virement au créancier, référence et coordonnées du bénéficiaire…' })}
                {input('conditions', 'Conditions particulières', { multiline: true, rows: 10, placeholder: 'Conditions convenues entre les parties…' })}
                <Alert status="info"><AlertIcon />Aucune pénalité n’est ajoutée automatiquement. Faites valider les conditions par les parties avant signature. Enregistrer ce document ne déclare aucun paiement.</Alert>
              </>}
            </VStack>
            <Box minW={0}>
              <Text fontWeight="bold" mb={2}>Aperçu de l’échéancier</Text>
              <iframe title="Aperçu de l’échéancier" sandbox="" srcDoc={toPreviewDocument(html, { type: 'INSTALLMENT' })} style={{ width: '100%', height: '65vh', border: '1px solid #cbd5e1', borderRadius: 8 }} />
            </Box>
          </Grid>
        </ModalBody>
        <ModalFooter gap={3} flexWrap="wrap">
          <Button variant="ghost" onClick={onClose} isDisabled={saving}>Annuler</Button>
          {step > 0 && <Button leftIcon={<FiChevronLeft />} onClick={() => setStep(step - 1)} isDisabled={saving}>Précédent</Button>}
          {step < 2
            ? <Button colorScheme="rbe" rightIcon={<FiChevronRight />} onClick={() => setStep(step + 1)}>Suivant</Button>
            : <HStack flexWrap="wrap">
              <Button leftIcon={<FiPrinter />} isDisabled={!logosReady || saving} onClick={() => { if (validate()) printHtml(html, { type: 'INSTALLMENT' }); }}>Imprimer / PDF</Button>
              <Button colorScheme="rbe" leftIcon={<FiSave />} onClick={save} isLoading={saving} isDisabled={!logosReady}>Enregistrer l’échéancier</Button>
            </HStack>}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
