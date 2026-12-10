import MyRBELayout from '../components/Layout/MyRBELayout';
import React, { useEffect, useRef, useState } from 'react';
import { Badge, Box, Button, Card, CardBody, CardHeader, Divider, Heading, HStack, Icon, IconButton, Input, Modal, ModalBody, ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalOverlay, SimpleGrid, Text, Textarea, VStack, useDisclosure, useToast } from '@chakra-ui/react';
import { FiArrowLeft, FiBook, FiCheckCircle, FiEdit2, FiFileText, FiFolder, FiShield, FiTool, FiTrash2, FiUpload, FiUsers } from 'react-icons/fi';
import { useNavigate, useParams } from 'react-router-dom';

import { apiClient } from '../api/config';
import { fetchCSRFToken, getStoredCSRFToken } from '../lib/csrfClient';

const procedures = [
  { id: 'vehicules', code: 'PARC', title: 'Procédures véhicules', description: 'Exploitation, entretien et suivi du parc.', icon: FiUsers, color: 'blue' },
  { id: 'commerciales', code: 'COM', title: 'Procédures commerciales', description: 'Demandes, prestations et relation partenaires.', icon: FiFileText, color: 'teal' },
  { id: 'tournage-safe', code: 'SAFE', title: 'Procédures TOURNAGE & SAFE', description: 'Préparation terrain, tournage et prévention.', icon: FiTool, color: 'orange' },
  { id: 'securite', code: 'SEC', title: 'Procédures Sécurité', description: "Consignes, contrôles et remontées d'incidents.", icon: FiShield, color: 'purple' },
];
const API_BASE = (import.meta?.env?.VITE_API_URL || '').replace(/\/+$/, '');

function PdfThumbnail({ document }) {
  const canvasRef = useRef(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
  let cancelled = false;
  let pdfDocument = null;
  const render = async () => {
      try {
        const pdfjs = await import('pdfjs-dist/build/pdf.mjs');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const response = await fetch(`${API_BASE}${document.filePath}`, { headers: { Authorization: `Bearer ${localStorage.getItem('token')}` } });
  if (!response.ok) throw new Error('PDF inaccessible');
  const data = new Uint8Array(await response.arrayBuffer());
  pdfDocument = await pdfjs.getDocument({ data }).promise;
  const page = await pdfDocument.getPage(1);
  const viewport = page.getViewport({ scale: 0.45 });
  const canvas = canvasRef.current;
  if (!canvas || cancelled) return;
  const context = canvas.getContext('2d');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvasContext: context, viewport }).promise;
      } catch {
        if (!cancelled) setUnavailable(true);
      }
  };
  render();
  return () => { cancelled = true; pdfDocument?.destroy(); };
  }, [document.filePath]);

  return <Box h="210px" bg="gray.100" display="flex" alignItems="center" justifyContent="center" overflow="hidden">{unavailable ? <VStack color="gray.500"><FiFileText size={40} /><Text fontSize="xs">Aperçu indisponible</Text></VStack> : <Box as="canvas" ref={canvasRef} maxW="100%" maxH="100%" boxShadow="sm" />}</Box>;
}

function ProcedureUploadModal({ category, isOpen, onClose, onPublished }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const close = () => { setTitle(''); setDescription(''); setFile(null); if (fileRef.current) fileRef.current.value = ''; onClose(); };
  const publish = async () => {
    if (!title.trim() || !file) return toast({ status: 'warning', title: 'Titre et PDF requis' });
    if (file.type !== 'application/pdf') return toast({ status: 'error', title: 'Format invalide', description: 'Sélectionnez un fichier PDF.' });
    try {
      setSubmitting(true);
  await fetchCSRFToken(API_BASE);
  const formData = new FormData();
  formData.append('categoryId', category.id);
  formData.append('title', title.trim());
  formData.append('description', description.trim());
  formData.append('file', file);
  const response = await fetch(`${API_BASE}/api/procedures/documents`, { method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'X-CSRF-Token': getStoredCSRFToken() || '' }, body: formData });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Publication impossible');
  toast({ status: 'success', title: 'Procédure publiée' });
  onPublished(data.document);
  close();
    } catch (error) { toast({ status: 'error', title: 'Publication impossible', description: error.message }); }
    finally { setSubmitting(false); }
  };
  return <Modal isOpen={isOpen} onClose={close} isCentered><ModalOverlay /><ModalContent><ModalHeader>Ajouter une procédure</ModalHeader><ModalCloseButton /><ModalBody><VStack align="stretch" spacing={4}><Box><Text fontSize="sm" fontWeight="700">Catégorie</Text><Text color="gray.600">{category.title}</Text></Box><Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Titre de la procédure" /><Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Description courte" resize="vertical" /><Input ref={fileRef} type="file" accept="application/pdf,.pdf" p={1} onChange={(event) => setFile(event.target.files?.[0] || null)} /></VStack></ModalBody><ModalFooter><Button variant="ghost" onClick={close}>Annuler</Button><Button colorScheme="blue" leftIcon={<FiUpload />} isLoading={submitting} onClick={publish}>Publier</Button></ModalFooter></ModalContent></Modal>;
}

function ProcedureReplaceModal({ document, isOpen, onClose, onUpdated }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const close = () => { setFile(null); if (fileRef.current) fileRef.current.value = ''; onClose(); };
  const replace = async () => {
    if (!file) return toast({ status: 'warning', title: 'PDF requis' });
    if (file.type !== 'application/pdf') return toast({ status: 'error', title: 'Format invalide', description: 'Sélectionnez un fichier PDF.' });
    try {
      setSubmitting(true);
      await fetchCSRFToken(API_BASE);
      const formData = new FormData();
      formData.append('file', file);
      const response = await fetch(`${API_BASE}/api/procedures/documents/${document.id}`, { method: 'PUT', headers: { Authorization: `Bearer ${localStorage.getItem('token')}`, 'X-CSRF-Token': getStoredCSRFToken() || '' }, body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Mise à jour impossible');
      toast({ status: 'success', title: 'Procédure mise à jour' });
      onUpdated(data.document);
      close();
    } catch (error) { toast({ status: 'error', title: 'Mise à jour impossible', description: error.message }); }
    finally { setSubmitting(false); }
  };
  if (!document) return null;
  return <Modal isOpen={isOpen} onClose={close} isCentered><ModalOverlay /><ModalContent><ModalHeader>Mettre à jour la procédure</ModalHeader><ModalCloseButton /><ModalBody><VStack align="stretch" spacing={4}><Box><Text fontSize="sm" fontWeight="700">{document.title}</Text><Text fontSize="sm" color="gray.600">Le PDF actuel sera remplacé. Le titre et la description sont conservés.</Text></Box><Input ref={fileRef} type="file" accept="application/pdf,.pdf" p={1} onChange={(event) => setFile(event.target.files?.[0] || null)} /></VStack></ModalBody><ModalFooter><Button variant="ghost" onClick={close}>Annuler</Button><Button colorScheme="orange" leftIcon={<FiEdit2 />} isLoading={submitting} onClick={replace}>Mettre à jour</Button></ModalFooter></ModalContent></Modal>;
}

export default function Procedures() {
  const navigate = useNavigate();
  const { categoryId } = useParams();
  const toast = useToast();
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { isOpen: isReplaceOpen, onOpen: onReplaceOpen, onClose: onReplaceClose } = useDisclosure();
  const selectedCategory = procedures.find((procedure) => procedure.id === categoryId);
  const [documents, setDocuments] = useState([]);
  const [canPublish, setCanPublish] = useState(false);
  const [loading, setLoading] = useState(Boolean(categoryId));
  const [documentToReplace, setDocumentToReplace] = useState(null);

  useEffect(() => {
    if (!selectedCategory) return;
    let cancelled = false;
    const loadDocuments = async () => {
      try {
        setLoading(true);
        const data = await apiClient.get(`/procedures/documents?categoryId=${selectedCategory.id}`);
        if (!cancelled) { setDocuments(data?.documents || []); setCanPublish(Boolean(data?.canPublish)); }
      } catch (error) { if (!cancelled) toast({ status: 'error', title: 'Procédures indisponibles', description: error.message }); }
      finally { if (!cancelled) setLoading(false); }
    };
    loadDocuments();
    return () => { cancelled = true; };
  }, [selectedCategory?.id, toast]);

  if (categoryId && !selectedCategory) { navigate('/accueil/myrbe/procedures', { replace: true }); return null; }
  const deleteDocument = async (document) => {
    if (!window.confirm(`Supprimer « ${document.title} » ?`)) return;
    try {
      await apiClient.delete(`/procedures/documents/${document.id}`);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      toast({ status: 'success', title: 'Procédure supprimée' });
    } catch (error) { toast({ status: 'error', title: 'Suppression impossible', description: error.message }); }
  };
  const markDocumentViewed = (document) => {
    if (!document.hasUnreadUpdate) return;
    setDocuments((current) => current.map((item) => item.id === document.id ? { ...item, hasUnreadUpdate: false } : item));
    apiClient.post(`/procedures/documents/${document.id}/view`, {}).catch(() => {
      setDocuments((current) => current.map((item) => item.id === document.id ? { ...item, hasUnreadUpdate: true } : item));
    });
  };

  return (
    <MyRBELayout
      title="Procédures" subtitle="Référentiel opérationnel RétroBus Essonne" icon={FiBook}
      groups={[{ label: 'Référentiels', items: [
        { id: 'all', label: 'Tous les référentiels', icon: FiFolder, to: '/accueil/myrbe/procedures' },
        ...procedures.map(procedure => ({ id: procedure.id, label: procedure.title, description: procedure.description, icon: procedure.icon, to: `/accueil/myrbe/procedures/${procedure.id}` })),
      ] }]}
      active={categoryId || 'all'}
    >
      <VStack spacing={6} align="stretch">
        {selectedCategory ? (
          <>
            <HStack justify="space-between" flexWrap="wrap" spacing={3}>
              <Button leftIcon={<FiArrowLeft />} variant="ghost" onClick={() => navigate('/accueil/myrbe/procedures')}>
                Référentiels
              </Button>
              {canPublish && (
                <Button colorScheme="blue" leftIcon={<FiUpload />} onClick={onOpen}>
                  Importer un PDF
                </Button>
              )}
            </HStack>

            <Box bg="gray.50" borderWidth="1px" borderColor="gray.200" borderLeftWidth="4px" borderLeftColor={`${selectedCategory.color}.500`} p={{ base: 4, md: 5 }}>
              <HStack justify="space-between" align="start" spacing={4} flexWrap="wrap">
                <HStack spacing={3}>
                  <Box p={2} bg={`${selectedCategory.color}.100`} color={`${selectedCategory.color}.600`} borderRadius="md">
                    <Icon as={selectedCategory.icon} boxSize={5} />
                  </Box>
                  <Box>
                    <HStack spacing={2} mb={1}>
                      <Badge colorScheme={selectedCategory.color} variant="subtle">{selectedCategory.code}</Badge>
                      <Text fontSize="xs" color="gray.500">Collection active</Text>
                    </HStack>
                    <Heading size="sm" color="gray.800">{selectedCategory.title}</Heading>
                    <Text mt={1} fontSize="sm" color="gray.600">{selectedCategory.description}</Text>
                  </Box>
                </HStack>
                <Badge colorScheme="gray" px={2} py={1}>{documents.length} document{documents.length > 1 ? 's' : ''}</Badge>
              </HStack>
            </Box>

            <Divider />
            {loading ? (
              <Text color="gray.500">Chargement des procédures...</Text>
            ) : documents.length ? (
              <SimpleGrid columns={{ base: 2, sm: 3, md: 4, lg: 5 }} spacing={4}>
                {documents.map((document) => (
                  <Card key={document.id} overflow="hidden" borderWidth="1px" borderTopWidth="4px" borderTopColor={`${selectedCategory.color}.500`} bg="white" _hover={{ shadow: 'lg', transform: 'translateY(-2px)', borderColor: `${selectedCategory.color}.300` }} transition="all .2s">
                    <Box as="a" href={`${API_BASE}${document.filePath}`} target="_blank" rel="noreferrer" display="block" aria-label={`Ouvrir ${document.title}`} onClick={() => markDocumentViewed(document)}>
                      <PdfThumbnail document={document} />
                    </Box>
                    <CardBody p={3}>
                      <Heading size="xs" color={document.hasUnreadUpdate ? 'orange.500' : 'gray.800'} noOfLines={2}>{document.title}</Heading>
                      {document.description && <Text mt={1} fontSize="xs" color="gray.600" noOfLines={3}>{document.description}</Text>}
                      <HStack mt={3} pt={2} borderTop="1px solid" borderColor="gray.100" justify="space-between">
                        <Text fontSize="xs" color="gray.500">Éditée le {new Date(document.updatedAt || document.uploadedAt).toLocaleDateString('fr-FR')}</Text>
                        {canPublish && <IconButton size="xs" colorScheme="red" variant="ghost" aria-label={`Supprimer ${document.title}`} icon={<FiTrash2 />} onClick={() => deleteDocument(document)} />}
                      </HStack>
                      {canPublish && <Button mt={3} w="full" size="xs" colorScheme="orange" variant="outline" leftIcon={<FiEdit2 />} onClick={() => { setDocumentToReplace(document); onReplaceOpen(); }}>Mettre à jour la procédure</Button>}
                    </CardBody>
                  </Card>
                ))}
              </SimpleGrid>
            ) : (
              <Box py={12} textAlign="center" border="1px dashed" borderColor="gray.300" bg="gray.50">
                <Icon as={FiBook} boxSize={7} color="rbe.500" />
                <Heading mt={3} size="sm" color="gray.700">Collection vide</Heading>
                <Text mt={1} color="gray.600" fontSize="sm">Aucune procédure publiée dans cette catégorie.</Text>
              </Box>
            )}
            <ProcedureUploadModal category={selectedCategory} isOpen={isOpen} onClose={onClose} onPublished={(document) => setDocuments((current) => [document, ...current])} />
            <ProcedureReplaceModal document={documentToReplace} isOpen={isReplaceOpen} onClose={onReplaceClose} onUpdated={(updatedDocument) => setDocuments((current) => current.map((document) => document.id === updatedDocument.id ? updatedDocument : document))} />
          </>
        ) : (
          <>
            <Box borderLeft="4px solid" borderColor="rbe.500" pl={4}>
              <HStack spacing={2} mb={2}><Icon as={FiFolder} color="rbe.500" /><Heading size="md">Référentiels par activité</Heading></HStack>
              <Text color="gray.600">Accédez aux consignes et documents utiles selon votre domaine d’intervention.</Text>
            </Box>
            <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
              {procedures.map((procedure) => (
                <Card key={procedure.id} cursor="pointer" borderWidth="1px" borderColor="gray.200" borderLeftWidth="4px" borderLeftColor={`${procedure.color}.500`} bg="white" onClick={() => navigate(`/accueil/myrbe/procedures/${procedure.id}`)} _hover={{ shadow: 'lg', transform: 'translateY(-2px)', borderColor: `${procedure.color}.300` }} transition="all .2s">
                  <CardBody p={5}>
                    <HStack justify="space-between" align="start" mb={4}>
                      <HStack spacing={3}>
                        <Box p={2} bg={`${procedure.color}.100`} color={`${procedure.color}.600`} borderRadius="md"><Icon as={procedure.icon} boxSize={5} /></Box>
                        <Box><Badge colorScheme={procedure.color} mb={1}>{procedure.code}</Badge><Heading size="sm">{procedure.title}</Heading></Box>
                      </HStack>
                    </HStack>
                    <Text fontSize="sm" color="gray.600" minH={{ md: '40px' }}>{procedure.description}</Text>
                    <Button mt={4} size="sm" variant="outline" colorScheme={procedure.color} onClick={(event) => { event.stopPropagation(); navigate(`/accueil/myrbe/procedures/${procedure.id}`); }}>
                      Consulter la collection
                    </Button>
                  </CardBody>
                </Card>
              ))}
            </SimpleGrid>
          </>
        )}
        <HStack color="gray.600" fontSize="sm" pt={1}><Icon as={FiCheckCircle} color="green.500" /><Text>Les versions publiées constituent le référentiel consultable par les équipes.</Text></HStack>
      </VStack>
    </MyRBELayout>
  );
}
