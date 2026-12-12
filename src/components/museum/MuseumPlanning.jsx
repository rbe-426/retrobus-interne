import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AlertIcon, Badge, Box, Button, Checkbox, Drawer, DrawerBody, DrawerCloseButton, DrawerContent, DrawerFooter, DrawerHeader, DrawerOverlay, FormControl, FormLabel, Heading, HStack, Input, Menu, MenuButton, MenuItem, MenuList, Portal, Select, SimpleGrid, Spinner, Stack, Table, Tbody, Td, Text, Th, Thead, Tr, VStack, useToast } from '@chakra-ui/react';
import { museumAPI } from '../../api/museum';
import { localDate, mondayOf, shiftDate, onPlanningDate, planningDays, planningTimes, planningMinutes, planningInput, planningTextColor, planningCopies, planningKind, planningLabelKind } from '../../lib/museumPlanning';

const control = { bg: 'gray.800', borderColor: 'whiteAlpha.400', color: 'white' };
const dateLabel = date => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const hours = minutes => `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, '0')}`;

export default function MuseumPlanning({ members, staff, zones }) {
  const toast = useToast();
  const [week, setWeek] = useState(() => mondayOf(localDate()));
  const [items, setItems] = useState([]);
  const [labels, setLabels] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [drawer, setDrawer] = useState('');
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [clipboard, setClipboard] = useState(null);
  const [duplication, setDuplication] = useState(null);
  const [swap, setSwap] = useState(null);
  const pendingSwaps = useRef(new Map());
  const pendingCopies = useRef(new Map());
  const busyRef = useRef(false);
  const load = useCallback(async () => {
    const [planning, labelData] = await Promise.all([museumAPI.workspace.list('planning'), museumAPI.workspace.list('planning-labels')]);
    setItems(planning.records); setLabels(labelData.records); setLoaded(true);
  }, []);
  useEffect(() => { load().catch(err => { console.error('Planning Musée:', err); setError(err.message); }); }, [load]);
  const action = async callback => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    try { await callback(); }
    catch (err) { console.error('Planning Musée:', err); setError(err.message); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const close = () => { if (!busyRef.current) { setDrawer(''); setError(''); } };
  const days = Array.from({ length: 7 }, (_, index) => shiftDate(week, index));
  const people = [...new Set([...members.map(member => member.name), ...staff.map(person => person.nom), ...items.map(item => item.personnel)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  const visiblePeople = people.filter(name => name.toLowerCase().includes(search.toLowerCase()));
  const display = item => labels.find(label => label.id === item.labelId) || { nom: item.tache || item.zone || 'Affectation', color: '#475569' };
  const cellBlocks = cell => cell ? items.filter(item => item.personnel === cell.personnel && onPlanningDate(item, cell.date))
    .sort((a, b) => planningTimes(a).start.localeCompare(planningTimes(b).start) || a.id.localeCompare(b.id)) : [];
  const swapSource = cellBlocks(swap?.source);
  const swapTarget = cellBlocks(swap?.target);
  const sameSwapCell = swap && swap.source.personnel === swap.target.personnel && swap.source.date === swap.target.date;
  const needsAgreement = swap && swap.source.personnel !== swap.target.personnel;
  const openSwap = (personnel, date) => {
    setSwap({ source: { personnel, date }, target: { personnel, date }, agreed: false });
    setError(''); setDrawer('swap');
  };
  const exchangeCells = () => action(async () => {
    const data = { source: swap.source, target: swap.target, agreed: swap.agreed, expected: { source: swapSource, target: swapTarget } };
    const signature = JSON.stringify(data);
    if (!pendingSwaps.current.has(signature)) pendingSwaps.current.set(signature, crypto.randomUUID());
    const { planning } = await museumAPI.workspace.swapPlanning({ ...data, requestId: pendingSwaps.current.get(signature) });
    if (!Array.isArray(planning)) throw new Error('Réponse d’échange invalide. Réessayez.');
    pendingSwaps.current.delete(signature);
    setItems(planning); setDrawer(''); setSwap(null);
    toast({ title: 'Créneaux échangés', status: 'success', duration: 3000 });
  });
  const open = (personnel = '', date = week, item = null) => {
    if (busyRef.current) return;
    setForm(item ? { ...item, ...planningTimes(item), legacyRecurring: !item.date, date: item.date || date, recurring: item.recurring ?? !item.date, until: item.until || '', labelId: item.labelId || '' } : { personnel, date, start: '09:00', end: '12:00', tache: '', zone: '', labelId: '', recurring: false, until: '' });
    setError(''); setDrawer('assignment');
  };
  const copyCell = (blocks, personnel, date) => {
    if (!blocks.length || busyRef.current) return;
    setClipboard({ blocks: blocks.map(item => ({ ...item })), personnel, date });
    toast({ title: `${blocks.length} créneau(x) copié(s)`, status: 'info', duration: 2000 });
  };
  const pasteCells = (blocks, personnel, dates) => action(async () => {
    const records = planningCopies(blocks, personnel, dates);
    const signature = JSON.stringify(records);
    if (!pendingCopies.current.has(signature)) pendingCopies.current.set(signature, crypto.randomUUID());
    const { records: saved, planning } = await museumAPI.workspace.copyPlanning(pendingCopies.current.get(signature), records);
    if (!Array.isArray(planning)) throw new Error('Réponse de remplacement invalide. Vérifiez la mise à jour de l’API puis réessayez.');
    pendingCopies.current.delete(signature);
    setItems(planning);
    setDrawer('');
    toast({ title: `Cellule(s) remplacée(s) : ${saved.length} créneau(x)`, status: 'success', duration: 3000 });
  });
  const openDuplication = (blocks, personnel, date) => {
    setDuplication({ blocks: blocks.map(item => ({ ...item })), personnel, sourceDate: date, dates: [], nextDate: shiftDate(date, 1) });
    setError(''); setDrawer('duplicate');
  };
  const toggleDate = date => setDuplication(current => ({
    ...current, dates: current.dates.includes(date) ? current.dates.filter(value => value !== date) : [...current.dates, date].sort()
  }));
  const save = () => action(async () => {
    if (drawer === 'labels') {
      if (!form.nom?.trim() || !/^#[0-9a-f]{6}$/i.test(form.color)) throw new Error('Libellé et couleur valides requis.');
      const data = { nom: form.nom.trim(), color: form.color, kind: planningLabelKind(form) };
      const { record } = form.id ? await museumAPI.workspace.update('planning-labels', form.id, data) : await museumAPI.workspace.create('planning-labels', data);
      setLabels(current => [...current.filter(label => label.id !== record.id), record]);
      setForm({ nom: '', color: '#7c3aed' });
    } else {
      const data = planningInput(form);
      const { record } = form.id ? await museumAPI.workspace.update('planning', form.id, data) : await museumAPI.workspace.create('planning', data);
      setItems(current => [...current.filter(item => item.id !== record.id), record]); setDrawer('');
    }
  });
  const remove = () => {
    if (!window.confirm(form.recurring ? 'Supprimer toute cette affectation récurrente, sur toutes les semaines ?' : 'Supprimer cette affectation ?')) return;
    action(async () => { await museumAPI.workspace.remove('planning', form.id); setItems(current => current.filter(item => item.id !== form.id)); setDrawer(''); });
  };
  const alert = error && <Alert status="error" color="gray.900"><AlertIcon />{error}</Alert>;
  const overlaps = form.personnel && form.date && form.start && form.end && items.filter(item => item.id !== form.id && item.personnel === form.personnel && onPlanningDate(item, form.date)).some(item => {
    const times = planningTimes(item);
    return times.start < form.end && times.end > form.start;
  });
  return <VStack align="stretch" spacing={5}>
    <Heading size="lg" color="white">Plannings & affectations</Heading>
    <Stack direction={{ base: 'column', lg: 'row' }} justify="space-between">
      <HStack flexWrap="wrap">
        <Button aria-label="Semaine précédente" onClick={() => setWeek(shiftDate(week, -7))}>‹</Button>
        <Text color="white">Du {dateLabel(week)} au {dateLabel(days[6])} {days[6].slice(0, 4)}</Text>
        <Button aria-label="Semaine suivante" onClick={() => setWeek(shiftDate(week, 7))}>›</Button>
        <Button onClick={() => setWeek(mondayOf(localDate()))}>Aujourd’hui</Button>
      </HStack>
      <HStack flexWrap="wrap"><Button colorScheme="purple" isDisabled={!loaded} onClick={() => open()}>Nouvelle affectation</Button><Button isDisabled={!loaded} onClick={() => { setForm({ nom: '', color: '#7c3aed' }); setDrawer('labels'); setError(''); }}>Libellés & couleurs</Button><Button isLoading={busy} onClick={() => action(load)}>Actualiser</Button></HStack>
    </Stack>
    {!drawer && alert}
    {!loaded ? (error ? <Button onClick={() => action(load)}>Réessayer</Button> : <Spinner />) : <>
      <Input {...control} placeholder="Rechercher une personne" aria-label="Rechercher une personne" value={search} onChange={event => setSearch(event.target.value)} />
      <HStack flexWrap="wrap">{labels.map(label => <Badge key={label.id} bg={label.color} color={planningTextColor(label.color)} px={3} py={1}>{label.nom}{planningLabelKind(label) !== 'work' && ' · hors total'}</Badge>)}</HStack>
      <Text color="whiteAlpha.700" fontSize="sm">Cliquez sur + dans une case pour ajouter un créneau, ou sur un bloc pour le modifier. ↻ = chaque semaine. Les anciennes affectations sans date restent des récurrences hebdomadaires.</Text>
      <Text color="whiteAlpha.700" fontSize="sm">Le menu ⋯ permet de copier, remplacer ou échanger des cellules. Ctrl/Cmd+C et Ctrl/Cmd+V fonctionnent aussi sur une cellule sélectionnée.</Text>
      {clipboard && <HStack flexWrap="wrap"><Text color="purple.200" role="status">{clipboard.blocks.length} créneau(x) copié(s) : {clipboard.personnel}, {dateLabel(clipboard.date)}. Le collage remplace tous les créneaux de la cellule cible, uniquement à cette date.</Text><Button size="xs" onClick={() => setClipboard(null)}>Vider la copie</Button></HStack>}
      <Box overflowX="auto" borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="lg">
        <Table size="sm" sx={{ tableLayout: 'fixed', minWidth: '1120px', 'th, td': { borderColor: 'whiteAlpha.200' }, th: { px: 2, py: 2 } }}>
          <Thead bg="gray.800"><Tr><Th w="170px" color="white" position="sticky" left={0} bg="gray.800" zIndex={2}>Personnel</Th>{days.map((date, i) => <Th key={date} color={date === localDate() ? 'purple.200' : 'white'} bg={date === localDate() ? 'purple.900' : undefined}>{planningDays[i]}<Text mt={0.5}>{dateLabel(date)}</Text></Th>)}<Th w="75px" color="white">Total</Th></Tr></Thead>
          <Tbody>{visiblePeople.map(person => {
            let total = 0;
            return <Tr key={person}>
              <Td position="sticky" left={0} bg="gray.800" zIndex={1} color="white" fontWeight="bold" fontSize="xs" verticalAlign="top" px={2} py={2}>{person}</Td>
              {days.map(date => {
                const blocks = items.filter(item => item.personnel === person && onPlanningDate(item, date)).sort((a, b) => planningTimes(a).start.localeCompare(planningTimes(b).start));
                total += blocks.reduce((sum, item) => sum + planningMinutes(item, labels), 0);
                return <Td key={date} verticalAlign="top" p={1} bg={date === localDate() ? 'whiteAlpha.100' : 'gray.900'}
                  tabIndex={0} aria-label={`Cellule ${person}, ${date}`} _focusVisible={{ outline: '2px solid', outlineColor: 'purple.300', outlineOffset: '-2px' }}
                  onKeyDown={event => {
                    if (event.target !== event.currentTarget || !(event.ctrlKey || event.metaKey) || event.repeat || busyRef.current) return;
                    if (event.key.toLowerCase() === 'c' && blocks.length) { event.preventDefault(); copyCell(blocks, person, date); }
                    if (event.key.toLowerCase() === 'v' && clipboard) { event.preventDefault(); pasteCells(clipboard.blocks, person, [date]); }
                  }}>
                  <VStack align="stretch" spacing={0.5}>{blocks.map(item => {
                    const label = display(item);
                    const kind = planningKind(item, labels);
                    const detail = [label.nom, item.horaire, item.zone, item.tache, kind === 'work' ? '' : `${kind === 'rest' ? 'Repos' : 'Pause'} : hors total`].filter(Boolean).join(' · ');
                    return <Button key={item.id} h="38px" minH="38px" px={1.5} py={1} minW={0} bg={label.color} color={planningTextColor(label.color)} textAlign="left" justifyContent="start" _hover={{ filter: 'brightness(1.15)' }} onClick={() => open(person, date, item)} title={detail} aria-label={`${person}, ${dateLabel(date)}, ${label.nom}, ${item.horaire}`}>
                      <Box minW={0} w="full" lineHeight="1.2"><Text fontSize="11px" fontWeight="bold" isTruncated>{label.nom} {(item.recurring || !item.date) && '↻'}</Text><Text fontSize="10px" isTruncated>{item.horaire || 'Horaire à préciser'}{kind !== 'work' && ` · ${kind === 'rest' ? 'Repos' : 'Pause'}`}</Text></Box>
                    </Button>;
                  })}<HStack justify="space-between">
                    <Button size="xs" h={5} minW={5} p={0} variant="ghost" color="whiteAlpha.700" aria-label={`Ajouter pour ${person} le ${date}`} onClick={() => open(person, date)}>+</Button>
                    <Menu isLazy><MenuButton as={Button} size="xs" h={5} minW={5} p={0} variant="ghost" color="whiteAlpha.800" isDisabled={busy} aria-label={`Actions pour ${person} le ${date}`}>⋯</MenuButton>
                      <Portal><MenuList bg="gray.800" color="white" borderColor="whiteAlpha.400" sx={{ button: { bg: 'gray.800', _focus: { bg: 'gray.700' }, _hover: { bg: 'gray.700' } } }}>
                        <MenuItem isDisabled={!blocks.length} onClick={() => copyCell(blocks, person, date)}>Copier la cellule</MenuItem>
                        <MenuItem isDisabled={!clipboard} onClick={() => pasteCells(clipboard.blocks, person, [date])}>Coller et remplacer la cellule</MenuItem>
                        <MenuItem isDisabled={!blocks.length} onClick={() => openDuplication(blocks, person, date)}>Dupliquer sur plusieurs dates</MenuItem>
                        <MenuItem onClick={() => openSwap(person, date)}>Échanger les créneaux</MenuItem>
                      </MenuList></Portal>
                    </Menu>
                  </HStack></VStack>
                </Td>;
              })}
              <Td color="white" verticalAlign="top">{hours(total)}</Td>
            </Tr>;
          })}</Tbody>
        </Table>
      </Box>
      {!visiblePeople.length && <Text color="whiteAlpha.700">Aucune personne à afficher. Ajoutez une affectation ou modifiez la recherche.</Text>}
      <Text color="whiteAlpha.600" fontSize="xs">Total = heures de travail uniquement. Les blocs Pause et Repos sont exclus, sans être soustraits des autres blocs. Les chevauchements ne sont pas déduits ; les horaires anciens non reconnus ne sont pas comptabilisés.</Text>
    </>}
    <Drawer isOpen={Boolean(drawer)} onClose={close} size="md" closeOnOverlayClick={!busy} closeOnEsc={!busy}>
      <DrawerOverlay /><DrawerContent bg="gray.900" color="white"><DrawerCloseButton isDisabled={busy} />
        <DrawerHeader>{drawer === 'swap' ? 'Échanger les créneaux' : drawer === 'duplicate' ? 'Dupliquer la cellule' : drawer === 'labels' ? 'Libellés & couleurs' : form.id ? 'Modifier l’affectation' : 'Nouvelle affectation'}</DrawerHeader>
        <DrawerBody><VStack align="stretch" spacing={4}>{alert}
          {drawer === 'swap' && swap ? <>
            <Text>Cellule de départ : {swap.source.personnel} — {dateLabel(swap.source.date)} {swap.source.date.slice(0, 4)}</Text>
            <FormControl><FormLabel>Échanger avec</FormLabel><Select {...control} sx={{ option: { bg: 'gray.800', color: 'white' } }} aria-label="Échanger avec" isDisabled={busy} value={swap.target.personnel} onChange={event => setSwap({ ...swap, target: { ...swap.target, personnel: event.target.value }, agreed: false })}>{people.map(name => <option key={name} value={name}>{name}</option>)}</Select></FormControl>
            <FormControl><FormLabel>Date de l’autre cellule</FormLabel><Input {...control} aria-label="Date de l’autre cellule" type="date" isDisabled={busy} value={swap.target.date} onChange={event => setSwap({ ...swap, target: { ...swap.target, date: event.target.value }, agreed: false })} /></FormControl>
            <HStack flexWrap="wrap">{days.map(date => <Button key={date} size="xs" isDisabled={busy} colorScheme={date === swap.target.date ? 'purple' : 'gray'} onClick={() => setSwap({ ...swap, target: { ...swap.target, date }, agreed: false })}>{dateLabel(date)}</Button>)}</HStack>
            {[[swap.source, swapSource, swapTarget], [swap.target, swapTarget, swapSource]].map(([cell, before, after], index) => <Box key={index} p={3} borderWidth="1px" borderColor="whiteAlpha.300" borderRadius="md">
              <Text fontWeight="bold">{cell.personnel} — {dateLabel(cell.date)}</Text>
              <Text fontSize="sm" color="whiteAlpha.700">Actuellement : {before.length} créneau(x), {hours(before.reduce((sum, item) => sum + planningMinutes(item, labels), 0))} travaillées</Text>
              <Text mt={2} fontWeight="bold">Après l’échange :</Text>
              {!after.length && <Text fontSize="sm">Cellule vide</Text>}
              {after.map(item => <Text key={item.id} fontSize="sm">{item.horaire || 'Horaire à préciser'} — {display(item).nom}{planningKind(item, labels) !== 'work' && ' · hors total'}</Text>)}
              <Text fontSize="sm">Total : {hours(after.reduce((sum, item) => sum + planningMinutes(item, labels), 0))} travaillées</Text>
            </Box>)}
            {sameSwapCell && <Text color="orange.200">Choisissez une autre date ou une autre personne.</Text>}
            {!swapSource.length && !swapTarget.length && <Text color="orange.200">Les deux cellules sont vides.</Text>}
            <Alert status="info" color="gray.900"><AlertIcon />Tous les créneaux sont échangés, pauses et repos inclus. Seules ces deux dates changent ; les autres occurrences hebdomadaires sont conservées.</Alert>
            {needsAgreement && <Checkbox isDisabled={busy} isChecked={swap.agreed} onChange={event => setSwap({ ...swap, agreed: event.target.checked })}>Je confirme que les deux personnes ont donné leur accord</Checkbox>}
            <Button isLoading={busy} onClick={() => action(async () => { await load(); setSwap(current => ({ ...current, agreed: false })); })}>Actualiser l’aperçu</Button>
          </> : drawer === 'duplicate' && duplication ? <>
            <Text>{duplication.blocks.length} créneau(x) du {dateLabel(duplication.sourceDate)} à copier.</Text>
            <FormControl><FormLabel>Personnel destinataire</FormLabel><Input {...control} aria-label="Personnel destinataire" isDisabled={busy} value={duplication.personnel} onChange={event => setDuplication({ ...duplication, personnel: event.target.value })} list="museum-copy-people" /><datalist id="museum-copy-people">{people.map(name => <option key={name} value={name} />)}</datalist></FormControl>
            <Text fontWeight="bold">Dates de la semaine affichée</Text>
            {days.map(date => <Checkbox key={date} isDisabled={busy} isChecked={duplication.dates.includes(date)} onChange={() => toggleDate(date)}>{planningDays[(new Date(`${date}T12:00:00`).getDay() + 6) % 7]} {dateLabel(date)}</Checkbox>)}
            <FormControl><FormLabel>Autre date</FormLabel><HStack><Input {...control} aria-label="Autre date" type="date" isDisabled={busy} value={duplication.nextDate} onChange={event => setDuplication({ ...duplication, nextDate: event.target.value })} /><Button isDisabled={busy || !duplication.nextDate || duplication.dates.includes(duplication.nextDate)} onClick={() => toggleDate(duplication.nextDate)}>Ajouter la date</Button></HStack></FormControl>
            <Text>{duplication.dates.length} cellule(s) à remplacer — {duplication.dates.length * duplication.blocks.length} créneau(x) copié(s).</Text>
            {duplication.dates.map(date => <HStack key={date} justify="space-between"><Text>{dateLabel(date)} {date.slice(0, 4)}</Text><Button size="xs" isDisabled={busy} aria-label={`Retirer le ${date}`} onClick={() => toggleDate(date)}>Retirer</Button></HStack>)}
            <Alert status="warning" color="gray.900"><AlertIcon />Tous les créneaux des cellules choisies seront remplacés. Les séries hebdomadaires seront conservées sauf aux dates remplacées. Les copies sont ponctuelles.</Alert>
          </> : drawer === 'labels' ? <>
            {labels.map(label => <Button key={label.id} bg={label.color} color={planningTextColor(label.color)} onClick={() => setForm(label)}>{label.nom} — modifier</Button>)}
            <Button variant="outline" onClick={() => setForm({ nom: '', color: '#7c3aed' })}>Nouveau libellé</Button>
            <FormControl><FormLabel>Libellé</FormLabel><Input aria-label="Libellé" {...control} value={form.nom || ''} onChange={event => setForm({ ...form, nom: event.target.value })} placeholder="Accueil, atelier, repos…" /></FormControl>
            <FormControl><FormLabel>Couleur</FormLabel><Input type="color" aria-label="Couleur" h="50px" value={form.color || '#7c3aed'} onChange={event => setForm({ ...form, color: event.target.value })} /></FormControl>
            <FormControl><FormLabel>Nature du libellé</FormLabel><Select {...control} sx={{ option: { bg: 'gray.800', color: 'white' } }} aria-label="Nature du libellé" value={planningLabelKind(form)} onChange={event => setForm({ ...form, kind: event.target.value })}><option value="work">Travail — compté</option><option value="break">Pause — hors total</option><option value="rest">Repos — hors total</option></Select></FormControl>
            <Text fontSize="sm" color="whiteAlpha.700">PAUSE et REPOS sont reconnus par défaut comme non travaillés. La nature s’applique aux blocs qui suivent le libellé ; un bloc peut avoir sa propre nature.</Text>
            <Text fontSize="sm" color="whiteAlpha.700">Les modifications du libellé et de sa couleur s’appliquent à tous ses blocs.</Text>
          </> : <>
            <FormControl><FormLabel>Personnel</FormLabel><Input {...control} aria-label="Personnel" list="museum-planning-people" value={form.personnel || ''} onChange={event => setForm({ ...form, personnel: event.target.value })} /><datalist id="museum-planning-people">{people.map(name => <option key={name} value={name} />)}</datalist></FormControl>
            <FormControl><FormLabel>{form.legacyRecurring && form.recurring ? 'Date repère (jour de la semaine)' : form.recurring ? 'Date de début de la série' : 'Date'}</FormLabel><Input {...control} aria-label="Date" type="date" value={form.date || ''} onChange={event => setForm({ ...form, date: event.target.value })} /></FormControl>
            {form.legacyRecurring && form.recurring && <Text fontSize="sm">Ancienne série sans date de début : elle reste applicable aux semaines passées et futures.</Text>}
            <SimpleGrid columns={2} spacing={3}>{[['start', 'Début'], ['end', 'Fin']].map(([key, title]) => <FormControl key={key}><FormLabel>{title}</FormLabel><Input {...control} aria-label={title} type="time" value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} /></FormControl>)}</SimpleGrid>
            <FormControl><FormLabel>Libellé d’affectation</FormLabel><Select {...control} sx={{ option: { bg: 'gray.800', color: 'white' } }} aria-label="Libellé d’affectation" value={form.labelId || ''} onChange={event => setForm({ ...form, labelId: event.target.value })}><option value="">Sans libellé</option>{labels.map(label => <option key={label.id} value={label.id}>{label.nom}</option>)}</Select></FormControl>
            <FormControl><FormLabel>Nature du créneau</FormLabel><Select {...control} sx={{ option: { bg: 'gray.800', color: 'white' } }} aria-label="Nature du créneau" value={form.kind || ''} onChange={event => setForm({ ...form, kind: event.target.value })}><option value="">Selon le libellé / la tâche</option><option value="work">Travail — compté</option><option value="break">Pause — hors total</option><option value="rest">Repos — hors total</option></Select></FormControl>
            <Text fontSize="sm" color="whiteAlpha.700">{planningKind(form, labels) === 'work' ? 'Ce créneau compte dans les heures travaillées.' : 'Ce créneau reste visible mais ne compte pas dans les heures travaillées.'}</Text>
            <FormControl><FormLabel>Zone</FormLabel><Input {...control} aria-label="Zone" list="museum-planning-zones" value={form.zone || ''} onChange={event => setForm({ ...form, zone: event.target.value })} /><datalist id="museum-planning-zones">{[...new Set([...zones.map(zone => zone.nom), ...items.map(item => item.zone)].filter(Boolean))].map(zone => <option key={zone} value={zone} />)}</datalist></FormControl>
            <FormControl><FormLabel>Tâche / précision</FormLabel><Input {...control} aria-label="Tâche / précision" value={form.tache || ''} onChange={event => setForm({ ...form, tache: event.target.value })} /></FormControl>
            <Checkbox isChecked={Boolean(form.recurring)} onChange={event => setForm({ ...form, recurring: event.target.checked })}>Répéter chaque semaine</Checkbox>
            {form.recurring && <><FormControl><FormLabel>Jusqu’au (facultatif)</FormLabel><Input {...control} type="date" value={form.until || ''} onChange={event => setForm({ ...form, until: event.target.value })} /></FormControl><Alert status="info" color="gray.900"><AlertIcon />L’édition et la suppression concernent toute la série, pas uniquement la case sélectionnée.</Alert></>}
            {overlaps && <Alert status="warning" color="gray.900"><AlertIcon />Un autre créneau chevauche ces horaires à la date sélectionnée.</Alert>}
          </>}
        </VStack></DrawerBody>
        <DrawerFooter gap={2} flexWrap="wrap">{drawer === 'assignment' && form.id && <Button colorScheme="red" variant="outline" isDisabled={busy} onClick={remove}>Supprimer</Button>}<Button isDisabled={busy} onClick={close}>Fermer</Button>{drawer === 'swap' ? <Button colorScheme="purple" isLoading={busy} isDisabled={sameSwapCell || !swap?.target.date || (!swapSource.length && !swapTarget.length) || (needsAgreement && !swap.agreed)} onClick={exchangeCells}>Confirmer l’échange</Button> : drawer === 'duplicate' ? <Button colorScheme="purple" isLoading={busy} isDisabled={!duplication?.dates.length || !duplication.personnel.trim()} onClick={() => pasteCells(duplication.blocks, duplication.personnel, duplication.dates)}>Remplacer les cellules</Button> : <Button colorScheme="purple" isLoading={busy} onClick={save}>Enregistrer</Button>}</DrawerFooter>
      </DrawerContent>
    </Drawer>
  </VStack>;
}
