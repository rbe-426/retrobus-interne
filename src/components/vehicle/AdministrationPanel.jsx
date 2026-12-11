import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box, Tabs, TabList, TabPanels, Tab, TabPanel, VStack, HStack, Button, FormControl, FormLabel,
  Input, Textarea, Badge, Alert, AlertIcon, useToast, Spinner, SimpleGrid, Card, CardBody, CardHeader, Heading, Text,
  Table, Thead, Tbody, Tr, Th, Td, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalFooter, ModalCloseButton
} from '@chakra-ui/react';
import { DeleteIcon, DownloadIcon, EditIcon } from '@chakra-ui/icons';
import { apiClient } from '../../api/config';
import { readAdministrativePdf, insuranceFormValues, insuranceStatus } from '../../lib/administrativeDocuments';

function usePdfImport(setForm) {
  const toast = useToast();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState(false);
  const readingRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const handleFileChange = async (event, field) => {
    const file = event.target.files?.[0];
    if (!file || readingRef.current) return;
    readingRef.current = true;
    setReading(true);
    setFileError(false);
    setForm(previous => ({ ...previous, [field]: null }));
    try {
      const base64 = await readAdministrativePdf(file);
      if (mountedRef.current) {
        setForm(previous => ({ ...previous, [field]: base64 }));
      }
    } catch (error) {
      if (mountedRef.current) setFileError(true);
      toast({ status: 'error', title: 'Import PDF impossible', description: error.message });
    } finally {
      readingRef.current = false;
      if (mountedRef.current) setReading(false);
    }
  };
  return { reading, readingRef, fileError, handleFileChange };
}

const VehicleAdministrationPanel = ({ parc, onLoaded }) => {
  const [carteGrise, setCarteGrise] = useState(null);
  const [assurance, setAssurance] = useState(null);
  const [ct, setControleTechnique] = useState(null);
  const [ctAppointmentDate, setCtAppointmentDate] = useState('');
  const [certificat, setCertificat] = useState(null);
  const [certificatTemporaire, setCertificatTemporaire] = useState(null);
  const [echancier, setEchancier] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tabIndex, setTabIndex] = useState(0);
  const loadRequestRef = useRef(0);
  const toast = useToast();

  const loadAdministration = useCallback(async () => {
    const request = ++loadRequestRef.current;
    try {
      setLoading(true);
      setLoadError('');
      const [cgRes, assRes, ctRes, certRes, certTempRes, echRes] = await Promise.all([
        apiClient.get(`/vehicles/${encodeURIComponent(parc)}/cg`),
        apiClient.get(`/vehicles/${encodeURIComponent(parc)}/assurance`),
        apiClient.get(`/vehicles/${encodeURIComponent(parc)}/ct`),
        apiClient.get(`/vehicles/${encodeURIComponent(parc)}/certificat-cession`),
        apiClient.get(`/vehicles/${encodeURIComponent(parc)}/certificat-temporaire`),
        apiClient.get(`/vehicles/${encodeURIComponent(parc)}/echancier`)
      ]);
      if (request !== loadRequestRef.current) return;

      setCarteGrise(cgRes);
      setAssurance(assRes);
      setControleTechnique(ctRes?.latestCT || null);
      setCtAppointmentDate(ctRes?.appointmentDate ? String(ctRes.appointmentDate).slice(0, 10) : '');
      setCertificat(certRes);
      setCertificatTemporaire(certTempRes);
      setEchancier(Array.isArray(echRes) ? echRes : []);
      onLoaded?.({ cgRes, assRes, ctRes, certRes, certTempRes });
    } catch (error) {
      if (request !== loadRequestRef.current) return;
      setLoadError(error.message);
      toast({ status: 'error', title: 'Erreur de chargement', description: error.message });
    } finally {
      if (request === loadRequestRef.current) setLoading(false);
    }
  }, [parc, onLoaded, toast]);

  useEffect(() => {
    setTabIndex(0);
    loadAdministration();
    return () => { loadRequestRef.current += 1; };
  }, [loadAdministration]);

  async function deleteEchancierItem(id) {
    try {
      await apiClient.delete(`/vehicles/${parc}/echancier/${id}`);
      loadAdministration();
      toast({ status: 'success', title: 'Supprimé' });
    } catch (error) {
      toast({ status: 'error', title: 'Erreur', description: error.message });
    }
  }

  if (loading) return <Spinner />;
  if (loadError) return (
    <Alert status="error">
      <AlertIcon />
      <Text flex={1}>Documents indisponibles : {loadError}</Text>
      <Button size="sm" onClick={loadAdministration}>Réessayer</Button>
    </Alert>
  );

  return (
    <Box>
      <Tabs key={parc} index={tabIndex} onChange={setTabIndex} variant="enclosed">
        <TabList>
          <Tab>Cartes Grises</Tab>
          <Tab>Certificat Temporaire {certificatTemporaire?.isActive ? '✅' : '⭕'}</Tab>
          <Tab>Assurance {assurance?.isActive ? '✅' : assurance?.attestationPath ? '⚠️' : '❌'}</Tab>
          <Tab>Contrôle Technique {ct?.ctStatus === 'passed' ? '✅' : '⚠️'}</Tab>
          <Tab>Certificat de Cession {certificat?.imported ? '✅' : '⭕'}</Tab>
          <Tab>Échéancier</Tab>
        </TabList>

        <TabPanels>
          {/* CARTES GRISES */}
          <TabPanel>
            <VStack spacing={4} align="stretch">
              <CarteGriseForm parc={parc} data={carteGrise} onSave={loadAdministration} />
            </VStack>
          </TabPanel>

          {/* CERTIFICAT TEMPORAIRE */}
          <TabPanel>
            <VStack spacing={4} align="stretch">
              <CertificatTemporaireForm parc={parc} data={certificatTemporaire} onSave={loadAdministration} />
              {certificatTemporaire?.isActive && (
                <Alert status="warning">
                  <AlertIcon />
                  Certificat temporaire valide du {new Date(certificatTemporaire.dateDebut).toLocaleDateString('fr-FR')} au {new Date(certificatTemporaire.dateFin).toLocaleDateString('fr-FR')}
                </Alert>
              )}
            </VStack>
          </TabPanel>

          {/* ASSURANCE */}
          <TabPanel>
            <VStack spacing={4} align="stretch">
              <AssuranceForm parc={parc} data={assurance} onSave={loadAdministration} />
              {insuranceStatus(assurance) === 'incomplete' && (
                <Alert status="warning">
                  <AlertIcon />
                  Attestation enregistrée. Renseignez les dates de validité pour déterminer si l'assurance est à jour.
                </Alert>
              )}
              {assurance?.dateValidityEnd && (
                <Alert status={assurance.isActive ? 'success' : 'error'}>
                  <AlertIcon />
                  {assurance.isActive
                    ? `Assuré jusqu'au ${new Date(assurance.dateValidityEnd).toLocaleDateString('fr-FR')}${assurance.timeValidityEnd ? ` à ${assurance.timeValidityEnd}` : ''}`
                    : `Assurance expirée depuis le ${new Date(assurance.dateValidityEnd).toLocaleDateString('fr-FR')}`}
                </Alert>
              )}
            </VStack>
          </TabPanel>

          {/* CONTRÔLE TECHNIQUE */}
          <TabPanel>
            <VStack spacing={4} align="stretch">
              <ControleTechniqueAppointmentForm
                parc={parc}
                appointmentDate={ctAppointmentDate}
                onSave={loadAdministration}
              />
              {ct && (
                <Card>
                  <CardHeader>
                    <Heading size="md">Dernier CT</Heading>
                  </CardHeader>
                  <CardBody>
                    <SimpleGrid columns={2} spacing={4}>
                      <Box>
                        <Text fontWeight="bold">Date</Text>
                        <Text>{new Date(ct.ctDate).toLocaleDateString('fr-FR')}</Text>
                      </Box>
                      <Box>
                        <Text fontWeight="bold">Statut</Text>
                        <Badge colorScheme={ct.ctStatus === 'passed' ? 'green' : ct.ctStatus === 'contre-visite' ? 'yellow' : 'red'}>
                          {ct.ctStatus === 'passed' ? 'Réussi' : ct.ctStatus === 'contre-visite' ? 'Contre-visite' : 'Échoué'}
                        </Badge>
                      </Box>
                      {ct.nextCtDate && (
                        <Box>
                          <Text fontWeight="bold">Prochain CT</Text>
                          <Text>{new Date(ct.nextCtDate).toLocaleDateString('fr-FR')}</Text>
                        </Box>
                      )}
                      {ctAppointmentDate && (
                        <Box>
                          <Text fontWeight="bold">Rendez-vous de renouvellement</Text>
                          <Text>{new Date(`${ctAppointmentDate}T00:00:00`).toLocaleDateString('fr-FR')}</Text>
                        </Box>
                      )}
                      {ct.mileage && (
                        <Box>
                          <Text fontWeight="bold">Kilométrage</Text>
                          <Text>{ct.mileage} km</Text>
                        </Box>
                      )}
                    </SimpleGrid>
                    {ct.notes && <Text mt={4}><strong>Notes:</strong> {ct.notes}</Text>}
                  </CardBody>
                </Card>
              )}
              <ControleTechniqueForm parc={parc} onSave={loadAdministration} />
            </VStack>
          </TabPanel>

          {/* CERTIFICAT DE CESSION */}
          <TabPanel>
            <VStack spacing={4} align="stretch">
              {certificat?.imported ? (
                <Alert status="success">
                  <AlertIcon />
                  Certificat de cession importé le {new Date(certificat.dateImport).toLocaleDateString('fr-FR')}
                </Alert>
              ) : (
                <CertificatForm parc={parc} onSave={loadAdministration} />
              )}
            </VStack>
          </TabPanel>

          {/* ÉCHÉANCIER */}
          <TabPanel>
            <VStack spacing={4} align="stretch">
              <EchancierForm parc={parc} onSave={loadAdministration} />
              {echancier.length > 0 && (
                <Table variant="simple">
                  <Thead>
                    <Tr>
                      <Th>Type</Th>
                      <Th>Description</Th>
                      <Th>Date d'échéance</Th>
                      <Th>Statut</Th>
                      <Th>Actions</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {echancier.map(item => (
                      <Tr key={item.id}>
                        <Td>{item.type}</Td>
                        <Td>{item.description}</Td>
                        <Td>{new Date(item.dueDate).toLocaleDateString('fr-FR')}</Td>
                        <Td>
                          <Badge colorScheme={item.status === 'done' ? 'green' : item.status === 'expired' ? 'red' : 'blue'}>
                            {item.status}
                          </Badge>
                        </Td>
                        <Td>
                          <Button size="sm" variant="ghost" onClick={() => deleteEchancierItem(item.id)}>
                            <DeleteIcon />
                          </Button>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              )}
            </VStack>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </Box>
  );
};

  // ===== COMPOSANTS DES FORMULAIRES =====

  function CarteGriseForm({ parc, data, onSave }) {
    const toast = useToast();
    const [form, setForm] = useState({ notes: data?.notes || '' });
    const [saving, setSaving] = useState(false);
    const { reading, readingRef, fileError, handleFileChange } = usePdfImport(setForm);

    const handleSubmit = async () => {
      if (readingRef.current || saving) return;
      if (fileError || form.oldCGPath === null || form.newCGPath === null) {
        toast({ status: 'warning', title: 'Sélectionnez à nouveau le PDF non chargé.' });
        return;
      }
      try {
        setSaving(true);
        await apiClient.post(`/vehicles/${parc}/cg`, form);
        toast({ status: 'success', title: 'Carte grise mise à jour' });
        onSave();
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      } finally {
        setSaving(false);
      }
    };

    return (
      <Card>
        <CardHeader>
          <Heading size="md">Cartes Grises</Heading>
        </CardHeader>
        <CardBody>
          <VStack spacing={4}>
            <FormControl>
              <FormLabel>Ancienne CG (PDF)</FormLabel>
              <Input
                type="file"
                accept="application/pdf"
                isDisabled={reading || saving}
                onChange={(e) => handleFileChange(e, 'oldCGPath')}
              />
              {data?.oldCGPath && (
                <HStack mt={2}>
                  <Badge colorScheme={data.oldCGBarred ? 'red' : 'yellow'}>
                    {data.oldCGBarred ? 'Barrée ✓' : 'Barrée ✗'}
                  </Badge>
                  <Button size="sm" leftIcon={<DownloadIcon />}>Télécharger</Button>
                </HStack>
              )}
            </FormControl>

            <FormControl>
              <FormLabel>Nouvelle CG (PDF)</FormLabel>
              <Input
                type="file"
                accept="application/pdf"
                isDisabled={reading || saving}
                onChange={(e) => handleFileChange(e, 'newCGPath')}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Notes</FormLabel>
              <Textarea
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormControl>

            <Button colorScheme="blue" onClick={handleSubmit} isLoading={saving || reading} loadingText={reading ? 'Lecture du PDF…' : 'Enregistrement…'}>Enregistrer</Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  function CertificatTemporaireForm({ parc, data, onSave }) {
    const toast = useToast();
    const [form, setForm] = useState(data || { dateDebut: '', dateFin: '' });

    const handleSubmit = async () => {
      try {
        await apiClient.post(`/vehicles/${parc}/certificat-temporaire`, form);
        toast({ status: 'success', title: 'Certificat temporaire enregistré' });
        onSave();
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      }
    };

    return (
      <Card>
        <CardHeader>
          <Heading size="md">Certificat Temporaire</Heading>
        </CardHeader>
        <CardBody>
          <VStack spacing={4}>
            <FormControl isRequired>
              <FormLabel>Date Début</FormLabel>
              <Input
                type="date"
                value={form.dateDebut || ''}
                onChange={(e) => setForm({ ...form, dateDebut: e.target.value })}
              />
            </FormControl>

            <FormControl isRequired>
              <FormLabel>Date Fin</FormLabel>
              <Input
                type="date"
                value={form.dateFin || ''}
                onChange={(e) => setForm({ ...form, dateFin: e.target.value })}
              />
            </FormControl>

            {data?.isActive && (
              <Alert status="info">
                <AlertIcon />
                Valide du {new Date(data.dateDebut).toLocaleDateString('fr-FR')} au {new Date(data.dateFin).toLocaleDateString('fr-FR')}
              </Alert>
            )}

            <Button colorScheme="blue" onClick={handleSubmit}>Enregistrer</Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  function AssuranceForm({ parc, data, onSave }) {
    const toast = useToast();
    const [form, setForm] = useState(() => insuranceFormValues(data));
    const [saving, setSaving] = useState(false);
    const { reading, readingRef, fileError, handleFileChange } = usePdfImport(setForm);

    const handleSubmit = async () => {
      if (readingRef.current || saving) return;
      if (fileError) {
        toast({ status: 'warning', title: "Sélectionnez le PDF de l'attestation." });
        return;
      }
      if (!form.attestationPath && !form.dateValidityStart && !form.dateValidityEnd && !form.notes?.trim()) {
        toast({ status: 'warning', title: 'Ajoutez une attestation ou renseignez les informations de l’assurance.' });
        return;
      }
      try {
        setSaving(true);
        await apiClient.post(`/vehicles/${parc}/assurance`, form);
        toast({ status: 'success', title: 'Assurance mise à jour' });
        onSave();
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      } finally {
        setSaving(false);
      }
    };

    return (
      <Card>
        <CardHeader>
          <Heading size="md">Attestation d'Assurance</Heading>
        </CardHeader>
        <CardBody>
          <VStack spacing={4}>
            <FormControl>
              <FormLabel>Attestation d'assurance (PDF)</FormLabel>
              <Input
                type="file"
                accept="application/pdf"
                isDisabled={reading || saving}
                onChange={(event) => handleFileChange(event, 'attestationPath')}
              />
              {data?.attestationPath && (
                <HStack mt={2} wrap="wrap">
                  <Badge colorScheme="green">PDF enregistré</Badge>
                  <Button size="sm" variant="outline" leftIcon={<DownloadIcon />}
                    onClick={() => {
                      let objectUrl;
                      try {
                        const stored = data.attestationPath;
                        let href;
                        if (/^https?:\/\//i.test(stored)) href = stored;
                        else if (/^\/uploads\//.test(stored)) href = `${apiClient.baseURL}${stored}`;
                        else {
                          const base64 = stored.startsWith('data:') ? stored.split(',')[1] : stored;
                          const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
                          objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
                          href = objectUrl;
                        }
                        const link = document.createElement('a');
                        link.href = href;
                        link.download = `assurance-${parc}.pdf`;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        document.body.appendChild(link);
                        link.click();
                        link.remove();
                      } catch (error) {
                        toast({ status: 'error', title: 'Téléchargement impossible', description: error.message });
                      } finally {
                        if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
                      }
                    }}>
                    Télécharger l’attestation
                  </Button>
                </HStack>
              )}
              <Text fontSize="xs" color="gray.600" mt={1}>
                Choisir un fichier remplace le PDF enregistré. Les dates de validité sont à renseigner ci-dessous.
              </Text>
            </FormControl>

            <HStack spacing={4} w="full">
              <FormControl>
                <FormLabel>Date de validité (début)</FormLabel>
                <Input
                  type="date"
                  value={form.dateValidityStart || ''}
                  onChange={(e) => setForm({ ...form, dateValidityStart: e.target.value })}
                />
              </FormControl>
              <FormControl>
                <FormLabel>Heure (début)</FormLabel>
                <Input
                  type="time"
                  value={form.timeValidityStart || ''}
                  onChange={(e) => setForm({ ...form, timeValidityStart: e.target.value })}
                />
              </FormControl>
            </HStack>

            <HStack spacing={4} w="full">
              <FormControl>
                <FormLabel>Date de validité (fin)</FormLabel>
                <Input
                  type="date"
                  value={form.dateValidityEnd || ''}
                  onChange={(e) => setForm({ ...form, dateValidityEnd: e.target.value })}
                />
              </FormControl>
              <FormControl>
                <FormLabel>Heure (fin)</FormLabel>
                <Input
                  type="time"
                  value={form.timeValidityEnd || ''}
                  onChange={(e) => setForm({ ...form, timeValidityEnd: e.target.value })}
                />
              </FormControl>
            </HStack>

            <FormControl>
              <FormLabel>Notes</FormLabel>
              <Textarea
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormControl>

            <Button colorScheme="blue" onClick={handleSubmit} isLoading={saving || reading} loadingText={reading ? 'Lecture du PDF…' : 'Enregistrement…'}>Enregistrer</Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  function ControleTechniqueForm({ parc, onSave }) {
    const toast = useToast();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);
    const { reading, readingRef, fileError, handleFileChange } = usePdfImport(setForm);

    const handleSubmit = async () => {
      if (readingRef.current || saving) return;
      if (fileError) {
        toast({ status: 'warning', title: 'Sélectionnez à nouveau le PDF non chargé.' });
        return;
      }
      try {
        setSaving(true);
        await apiClient.post(`/vehicles/${parc}/ct`, form);
        toast({ status: 'success', title: 'CT enregistré' });
        onSave();
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      } finally {
        setSaving(false);
      }
    };

    return (
      <Card>
        <CardHeader>
          <Heading size="md">Ajouter un Contrôle Technique</Heading>
        </CardHeader>
        <CardBody>
          <VStack spacing={4}>
            <FormControl>
              <FormLabel>Attestation CT (PDF)</FormLabel>
              <Input
                type="file"
                accept="application/pdf"
                isDisabled={reading || saving}
                onChange={(event) => handleFileChange(event, 'attestationPath')}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Date du CT</FormLabel>
              <Input
                type="date"
                value={form.ctDate || ''}
                onChange={(e) => setForm({ ...form, ctDate: e.target.value })}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Statut</FormLabel>
              <select value={form.ctStatus || 'passed'} onChange={(e) => setForm({ ...form, ctStatus: e.target.value })}>
                <option value="passed">Réussi</option>
                <option value="contre-visite">Contre-visite requise</option>
                <option value="failed">Échoué</option>
              </select>
            </FormControl>

            <FormControl>
              <FormLabel>Prochain CT prévu</FormLabel>
              <Input
                type="date"
                value={form.nextCtDate || ''}
                onChange={(e) => setForm({ ...form, nextCtDate: e.target.value })}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Kilométrage</FormLabel>
              <Input
                type="number"
                value={form.mileage || ''}
                onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                placeholder="0"
              />
            </FormControl>

            <FormControl>
              <FormLabel>Notes</FormLabel>
              <Textarea
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormControl>

            <Button colorScheme="blue" onClick={handleSubmit} isLoading={saving || reading} loadingText={reading ? 'Lecture du PDF…' : 'Enregistrement…'}>Enregistrer</Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  function ControleTechniqueAppointmentForm({ parc, appointmentDate, onSave }) {
    const toast = useToast();
    const [date, setDate] = useState(appointmentDate);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
      setDate(appointmentDate);
    }, [appointmentDate]);

    const handleSubmit = async () => {
      try {
        setSaving(true);
        await apiClient.put(`/vehicles/${parc}/ct/appointment`, { appointmentDate: date || null });
        toast({ status: 'success', title: date ? 'Rendez-vous CT enregistré' : 'Rendez-vous CT supprimé' });
        onSave();
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      } finally {
        setSaving(false);
      }
    };

    return (
      <Card borderWidth="1px" borderColor="orange.300">
        <CardHeader>
          <Heading size="md">Rendez-vous de renouvellement du CT</Heading>
        </CardHeader>
        <CardBody>
          <VStack align="stretch" spacing={3}>
            <FormControl>
              <FormLabel>Date du rendez-vous CT</FormLabel>
              <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </FormControl>
            <Button colorScheme="orange" onClick={handleSubmit} isLoading={saving} alignSelf="flex-start">
              Enregistrer le rendez-vous
            </Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  function CertificatForm({ parc, onSave }) {
    const toast = useToast();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);
    const { reading, readingRef, handleFileChange } = usePdfImport(setForm);

    const handleSubmit = async () => {
      if (readingRef.current || saving) return;
      if (!form.certificatePath) {
        toast({ status: 'warning', title: 'Sélectionnez le PDF du certificat de cession.' });
        return;
      }
      try {
        setSaving(true);
        await apiClient.post(`/vehicles/${parc}/certificat-cession`, form);
        toast({ status: 'success', title: 'Certificat de cession importé' });
        onSave();
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      } finally {
        setSaving(false);
      }
    };

    return (
      <Card>
        <CardHeader>
          <Heading size="md">Importer Certificat de Cession</Heading>
        </CardHeader>
        <CardBody>
          <VStack spacing={4}>
            <Alert status="warning">
              <AlertIcon />
              Ce document ne peut être importé qu'une seule fois
            </Alert>

            <FormControl>
              <FormLabel>Certificat de cession (PDF)</FormLabel>
              <Input
                type="file"
                accept="application/pdf"
                isDisabled={reading || saving}
                onChange={(event) => handleFileChange(event, 'certificatePath')}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Notes</FormLabel>
              <Textarea
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormControl>

            <Button colorScheme="blue" onClick={handleSubmit} isLoading={saving || reading} loadingText={reading ? 'Lecture du PDF…' : 'Enregistrement…'}>Importer</Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

  function EchancierForm({ parc, onSave }) {
    const toast = useToast();
    const [form, setForm] = useState({});
    const [saving, setSaving] = useState(false);

    const handleSubmit = async () => {
      try {
        setSaving(true);
        await apiClient.post(`/vehicles/${parc}/echancier`, form);
        toast({ status: 'success', title: 'Échéancier ajouté' });
        onSave();
        setForm({});
      } catch (error) {
        toast({ status: 'error', title: 'Erreur', description: error.message });
      } finally {
        setSaving(false);
      }
    };

    return (
      <Card>
        <CardHeader>
          <Heading size="md">Ajouter à l'Échéancier</Heading>
        </CardHeader>
        <CardBody>
          <VStack spacing={4}>
            <FormControl>
              <FormLabel>Type</FormLabel>
              <select value={form.type || 'assurance'} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="assurance">Assurance</option>
                <option value="ct">Contrôle Technique</option>
                <option value="cg">Carte Grise</option>
              </select>
            </FormControl>

            <FormControl>
              <FormLabel>Description</FormLabel>
              <Input
                value={form.description || ''}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Ex: Renouvellement assurance"
              />
            </FormControl>

            <FormControl>
              <FormLabel>Date d'échéance</FormLabel>
              <Input
                type="date"
                value={form.dueDate || ''}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </FormControl>

            <FormControl>
              <FormLabel>Notes</FormLabel>
              <Textarea
                value={form.notes || ''}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormControl>

            <Button colorScheme="blue" onClick={handleSubmit} isLoading={saving}>Enregistrer</Button>
          </VStack>
        </CardBody>
      </Card>
    );
  }

export default VehicleAdministrationPanel;
