import { useEffect, useState } from 'react';
import {
  Alert, AlertIcon, Box, Button, Image, Modal, ModalBody, ModalCloseButton,
  ModalContent, ModalFooter, ModalHeader, ModalOverlay, Spinner,
} from '@chakra-ui/react';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export default function ExpenseAttachmentViewer({ attachment, onClose }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    let url;
    async function load() {
      try {
        const endpoint = attachment.kind === 'transfer-proof' ? 'transfer-proof' : 'attachment';
        const response = await fetch(`${API_BASE}/api/finance/expense-reports/${encodeURIComponent(attachment.reportId)}/${endpoint}`, {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
          signal: controller.signal,
        });
        if (!response.ok) {
          const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
          throw new Error(data?.error || `Impossible d’ouvrir la pièce jointe (HTTP ${response.status}).`);
        }
        const blob = await response.blob();
        if (!['application/pdf', 'image/jpeg', 'image/png', 'application/octet-stream'].includes(blob.type) || !blob.size) {
          throw new Error('Le serveur n’a pas renvoyé un justificatif valide.');
        }
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setFile({ url, type: blob.type });
      } catch (e) {
        if (!controller.signal.aborted) setError(e.message);
      }
    }
    load();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [attachment]);

  return (
    <Modal isOpen onClose={onClose} size="4xl" isCentered>
      <ModalOverlay />
      <ModalContent>
        <ModalHeader>{attachment.label || 'Pièce jointe'}</ModalHeader>
        <ModalCloseButton />
        <ModalBody>
          {error ? <Alert status="error"><AlertIcon />{error}</Alert> : !file ? <Spinner aria-label="Chargement du justificatif" /> : (
            file.type.startsWith('image/')
              ? <Image src={file.url} alt={attachment.label || 'Justificatif'} maxH="70vh" w="full" objectFit="contain" />
              : file.type === 'application/pdf'
                ? <Box as="iframe" title="Aperçu du justificatif" src={file.url} w="full" h="70vh" border={0} />
                : <Alert status="info"><AlertIcon />Téléchargez ce document pour le consulter.</Alert>
          )}
        </ModalBody>
        <ModalFooter gap={3}>
          {file && <Button as="a" href={file.url} download={attachment.label || 'justificatif'}>Télécharger</Button>}
          <Button onClick={onClose}>Fermer</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
