import MyRBELayout from '../components/Layout/MyRBELayout';
import React, { useEffect, useState } from 'react';
import { Badge, Box, Button, Card, CardBody, HStack, IconButton, Input, Text, Textarea, VStack, useToast } from '@chakra-ui/react';
import { FiFolder, FiPlus, FiThumbsUp, FiTrash2, FiUser } from 'react-icons/fi';
import { apiClient } from '../api/config';
import { useUser } from '../context/UserContext';

const NAVIGATION_GROUPS = [
  { label: 'Projets', items: [
    { id: 'all', label: 'Projets posés', description: 'Discuter et voter', icon: FiFolder },
    { id: 'mine', label: 'Mes projets', description: 'Ceux que j’ai soumis', icon: FiUser },
  ] },
  { label: 'Participer', items: [
    { id: 'submit', label: 'Soumettre un projet', description: 'Proposer une idée', icon: FiPlus },
  ] },
];

export default function AppelsProjets() {
  const toast = useToast();
  const { prenom, nom, username } = useUser();
  
  const [activeSection, setActiveSection] = useState('all');
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: '', description: '' });
  const [canModerate, setCanModerate] = useState(false);
  const authorName = [prenom, nom].filter(Boolean).join(' ') || username || 'Membre';
  

  const fail = (title, error) => toast({ status: 'error', title, description: error?.message });
  const sortProjects = (list) => [...list].sort((a, b) => b.votes - a.votes || new Date(b.createdAt) - new Date(a.createdAt));

  useEffect(() => {
    let cancelled = false;
    apiClient.get('/association-projects')
      .then((data) => { if (!cancelled) { setProjects(data?.projects || []); setCanModerate(Boolean(data?.canModerate)); } })
      .catch((error) => { if (!cancelled) fail('Projets indisponibles', error); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async () => {
    if (!form.title.trim() || !form.description.trim()) return;
    setSaving(true);
    try {
      const data = await apiClient.post('/association-projects', { ...form, authorName });
      setProjects((current) => sortProjects([data.project, ...current]));
      setForm({ title: '', description: '' });
      toast({ status: 'success', title: 'Projet soumis' });
      setActiveSection('mine');
    } catch (error) { fail('Soumission impossible', error); }
    finally { setSaving(false); }
  };

  const vote = async (project) => {
    try {
      const data = await apiClient.post(`/association-projects/${project.id}/vote`, {});
      setProjects((current) => sortProjects(current.map((item) => item.id === project.id ? { ...item, votes: data.votes, hasVoted: data.hasVoted } : item)));
    } catch (error) { fail('Vote impossible', error); }
  };

  const remove = async (project) => {
    if (!window.confirm(`Supprimer « ${project.title} » ?`)) return;
    try {
      await apiClient.delete(`/association-projects/${project.id}`);
      setProjects((current) => current.filter((item) => item.id !== project.id));
    } catch (error) { fail('Suppression impossible', error); }
  };

  
  const visibleProjects = activeSection === 'mine' ? projects.filter((project) => project.isOwner) : projects;

  

  const submitForm = <Card borderWidth="1px" bg="white" maxW="720px"><CardBody>
    <VStack align="stretch" spacing={3}>
      <Input placeholder="Titre du projet" maxLength={150} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
      <Textarea placeholder="Décrivez le projet : objectif, moyens, budget estimé…" rows={6} maxLength={4000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
      <Box><Button colorScheme="rbe" leftIcon={<FiPlus />} isLoading={saving} isDisabled={!form.title.trim() || !form.description.trim()} onClick={submit}>Soumettre</Button></Box>
    </VStack>
  </CardBody></Card>;

  const list = loading ? <Text color="gray.500">Chargement…</Text> : visibleProjects.length === 0 ? <Text color="gray.500">{activeSection === 'mine' ? 'Vous n’avez soumis aucun projet.' : 'Aucun projet posé pour le moment. Soyez le premier !'}</Text> : <VStack align="stretch" spacing={4}>{visibleProjects.map((project) => (
    <Card key={project.id} variant="outline" borderColor="gray.200" borderRadius="md" borderLeftWidth="4px" borderLeftColor="rbe.500" bg="white"><CardBody>
      <HStack align="flex-start" spacing={4}>
        <VStack spacing={1} minW="64px">
          <Button size="sm" variant={project.hasVoted ? 'solid' : 'outline'} colorScheme="rbe" leftIcon={<FiThumbsUp />} onClick={() => vote(project)} aria-label="Je suis d'accord">{project.votes}</Button>
          <Text fontSize="xs" color="gray.500">{project.hasVoted ? 'D’accord' : 'Pour'}</Text>
        </VStack>
        <VStack align="stretch" spacing={1} flex="1" minW={0}>
          <HStack><Text fontWeight="700">{project.title}</Text>{project.isOwner && <Badge colorScheme="green">Mon projet</Badge>}</HStack>
          <Text fontSize="sm" whiteSpace="pre-wrap">{project.description}</Text>
          <Text fontSize="xs" color="gray.500">Proposé par {project.authorName} le {new Date(project.createdAt).toLocaleDateString('fr-FR')}</Text>
        </VStack>
        {(project.isOwner || canModerate) && <IconButton size="sm" variant="ghost" colorScheme="red" icon={<FiTrash2 />} onClick={() => remove(project)} aria-label="Supprimer" />}
      </HStack>
    </CardBody></Card>
  ))}</VStack>;

  return <MyRBELayout
      title="Appels aux Projets" subtitle="Projets associatifs" icon={FiThumbsUp}
      groups={NAVIGATION_GROUPS} active={activeSection} onSelect={setActiveSection}
      headerActions={<Badge colorScheme="gray" variant="subtle">{projects.length} projet{projects.length > 1 ? 's' : ''}</Badge>}
    >
      {activeSection === 'submit' ? submitForm : list}
    </MyRBELayout>;
}
