import { useState } from 'react';
import {
  Alert, AlertIcon, Button, FormControl, FormLabel, Input, Modal, ModalBody,
  ModalContent, ModalFooter, ModalHeader, ModalOverlay, Select, Text, Textarea, VStack,
} from '@chakra-ui/react';
import { fetchWithCSRF } from '../../lib/csrfClient.js';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export default function ExpenseReportCorrection({ report, onClose, onSaved }) {
  const [form, setForm] = useState({
    type: ['Frais KM', 'Frais de déplacement'].includes(report.type) ? 'Frais KM' : 'NDF avec justificatif',
    description: report.description || '',
    amount: String(report.amount ?? ''),
    date: String(report.date || report.createdAt || '').slice(0, 10),
    notes: report.notes || '',
  });
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const change = key => event => setForm(current => ({ ...current, [key]: event.target.value }));
  const submit = async () => {
    if (!form.description.trim() || !form.date || !Number.isFinite(Number(form.amount)) || Number(form.amount) <= 0) {
      setError('Renseignez une description, une date et un montant positif.');
      return;
    }
    if (file && (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024)) {
      setError('Le justificatif doit être un PDF, JPG ou PNG de 10 Mo maximum.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const body = new FormData();
      Object.entries(form).forEach(([key, value]) => body.append(key, value));
      if (file) body.append('file', file);
      const response = await fetchWithCSRF(`${API_BASE}/api/finance/expense-reports/${encodeURIComponent(report.id)}/resubmit`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        body,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'La correction n’a pas été enregistrée.');
      onSaved(data.report);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} size={{ base: "full", md: "xl" }} scrollBehavior="inside" closeOnOverlayClick={false}>
      <ModalOverlay />
      <ModalContent my={{ base: 0, md: 8 }} borderRadius={{ base: 0, md: "lg" }}>
        <ModalHeader>Corriger et renvoyer la note</ModalHeader>
        <ModalBody>
          <VStack align="stretch" spacing={4} as="fieldset" disabled={saving} border={0} p={0}>
            <Alert status="warning"><AlertIcon /><Text whiteSpace="pre-wrap">{report.statusNotes || 'Correction demandée par la gestion des NDF.'}</Text></Alert>
            {error && <Alert status="error"><AlertIcon />{error}</Alert>}
            <FormControl><FormLabel htmlFor="correction-type">Type</FormLabel><Select id="correction-type" value={form.type} onChange={change('type')}><option>NDF avec justificatif</option><option>Frais KM</option></Select></FormControl>
            <FormControl isRequired><FormLabel htmlFor="correction-description">Description / mission</FormLabel><Input id="correction-description" maxLength={2000} value={form.description} onChange={change('description')} /></FormControl>
            <FormControl isRequired><FormLabel htmlFor="correction-amount">Montant (€)</FormLabel><Input id="correction-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={change('amount')} /></FormControl>
            <FormControl isRequired><FormLabel htmlFor="correction-date">Date</FormLabel><Input id="correction-date" type="date" value={form.date} onChange={change('date')} /></FormControl>
            <FormControl><FormLabel htmlFor="correction-notes">Détails et explications (trajet, distance…)</FormLabel><Textarea id="correction-notes" rows={7} maxLength={20000} value={form.notes} onChange={change('notes')} /></FormControl>
            {form.type === 'Frais KM' && <Text fontSize="sm">Si le trajet change, corrigez aussi la distance, le calcul et le montant dans les champs ci-dessus.</Text>}
            <FormControl><FormLabel htmlFor="correction-file">Nouveau justificatif (facultatif)</FormLabel><Input id="correction-file" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={event => setFile(event.target.files?.[0] || null)} /></FormControl>
            <Text fontSize="sm">Sans nouveau fichier, le justificatif existant est conservé. S’il est remplacé, son ancienne version reste archivée. Un fichier introuvable doit être joint à nouveau.</Text>
            <Text fontSize="sm">La note repassera en attente de validation après l’envoi.</Text>
          </VStack>
        </ModalBody>
        <ModalFooter gap={3} flexDirection={{ base: "column-reverse", sm: "row" }} alignItems="stretch" borderTopWidth="1px" pb="max(16px, env(safe-area-inset-bottom))">
          <Button minH="44px" onClick={onClose} isDisabled={saving}>Annuler</Button>
          <Button minH="44px" colorScheme="blue" onClick={submit} isLoading={saving}>Renvoyer pour validation</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
