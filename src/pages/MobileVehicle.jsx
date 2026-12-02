import {
  Box, Heading, Text, Button, Stack, Input, Textarea, VStack, HStack,
  Spinner, Center, useToast, Modal, ModalOverlay, ModalContent, ModalHeader,
  ModalCloseButton, ModalBody, ModalFooter, FormControl, FormLabel, Card, CardBody,
  Badge, Divider, SimpleGrid, Container, Tabs, TabList, TabPanels, Tab, TabPanel, Icon, Select, Checkbox, Image, ButtonGroup
} from "@chakra-ui/react";
import { useEffect, useRef, useState } from "react";
import { useParams, useSearchParams, useNavigate } from "react-router-dom";
import { FiAlertTriangle, FiCheckCircle, FiClipboard, FiClock, FiMapPin, FiPlay, FiStopCircle, FiCamera, FiWifiOff } from "react-icons/fi";
import { useUser } from "../context/UserContext";
import { API_BASE_URL } from "../api/config";
import {
  ANOMALY_CATEGORIES, ANOMALY_STATUSES, CHECKLIST, EVENT_TYPES, ROLL_TYPES, SEVERITIES,
  compressImage, isNetworkError, loadQueue, normalizeReport, operationalState, parseUsage, saveQueue
} from "../lib/mobileVehicle";

function PhotoPicker({ label, photos, onAdd, onRemove }) {
  return (
    <FormControl>
      <FormLabel>{label}</FormLabel>
      <HStack spacing={2} flexWrap="wrap">
        {photos.map((p, i) => (
          <Box key={i} position="relative">
            <Image src={p} boxSize="64px" objectFit="cover" borderRadius="md" />
            <Button size="xs" position="absolute" top="-6px" right="-6px" borderRadius="full" colorScheme="red" minW="20px" h="20px" p={0} onClick={() => onRemove(i)}>×</Button>
          </Box>
        ))}
        {photos.length < 3 && (
          <Button as="label" cursor="pointer" size="sm" leftIcon={<FiCamera />} variant="outline">
            Ajouter
            <input type="file" accept="image/*" capture="environment" multiple hidden onChange={onAdd} />
          </Button>
        )}
      </HStack>
    </FormControl>
  );
}

// Build API URLs that always include the /api prefix and support same-origin when no base is set
const BASE = (API_BASE_URL || (import.meta.env.VITE_API_URL || "")).replace(/\/+$/, "");
const PREFIX = (import.meta.env.VITE_API_PREFIX || localStorage.getItem('rbe_api_prefix') || "api").replace(/^\/+|\/+$/g, "");
const getVehiclesPath = () => `${PREFIX}/mobile/vehicles`;
const getOrigin = () => (localStorage.getItem('rbe_api_origin') || BASE).replace(/\/+$/, '');

const buildCandidates = (resourcePath) => {
  const path = String(resourcePath || '').replace(/^\/+/, '');
  const origin = getOrigin();
  const rel = `/${path}`; // relative (same-origin via dev proxy)
  const abs = origin ? `${origin}/${path}` : null;
  const list = [rel];
  if (abs) list.push(abs);
  return list;
};

const fetchJsonFirst = async (urls, init) => {
  let lastErr = null;
  for (const url of urls) {
    try {
      const r = await fetch(url, init);
      if (!r.ok) { lastErr = new Error(`HTTP ${r.status}`); continue; }
      const ct = (r.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) { lastErr = new Error('non-json'); continue; }
      return await r.json();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('fetch failed');
};

/**
 * Page mobile d'accès via QR
 * - URLs accepted: /mobile/v/:parc?t=<token> and
 *   /vehicules/administratif/rbep/:immatriculation-:parc?t=<token>
 * - If token valid, we fetch vehicle and allow anonymous writes via token header.
 * - If token invalid or absent, user must authenticate (matricule) via UserContext.
 */
export default function MobileVehicle() {
  const { parc: legacyParc, vehicleReference } = useParams();
  const parc = legacyParc || decodeURIComponent(vehicleReference || '').split('-').at(-1) || '';
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const nav = useNavigate();

  const tokenFromUrl = searchParams.get("t") || "";
  const { matricule: ctxMatricule, token: authToken, user, prenom, nom, roles } = useUser();
  // Matricule saisi à la main (le contexte ne fournit que celui du compte connecté)
  const [manualMatricule, setMatricule] = useState(() => sessionStorage.getItem('rbe_mobile_matricule') || "");
  const matricule = ctxMatricule || manualMatricule;

  const [token, setToken] = useState(tokenFromUrl || "");
  const [veh, setVeh] = useState(null);
  const [events, setEvents] = useState([]);
  const [usages, setUsages] = useState([]);
  const [loading, setLoading] = useState(true);

  // modals
  const [showAnomaly, setShowAnomaly] = useState(false);
  const [showPassage, setShowPassage] = useState(false);
  const [finishMode, setFinishMode] = useState(false);
  const [showEvent, setShowEvent] = useState(false);
  const [showExpress, setShowExpress] = useState(null); // 'start' | 'end'
  const [activeTab, setActiveTab] = useState(0); // 0: Vue d'ensemble, 1: Pointages, 2: Anomalies

  // formulaire anomalie
  const [anomCategory, setAnomCategory] = useState(ANOMALY_CATEGORIES[0]);
  const [anomSeverity, setAnomSeverity] = useState('A_TRAITER');
  const [anomLocation, setAnomLocation] = useState('');
  const [anomNote, setAnomNote] = useState('');
  const [anomPhotos, setAnomPhotos] = useState([]);
  const [anomGeo, setAnomGeo] = useState(null);
  // formulaire événement
  const [evtType, setEvtType] = useState(EVENT_TYPES[0]);
  const [evtNote, setEvtNote] = useState('');
  const [evtPhotos, setEvtPhotos] = useState([]);
  // pointage express
  const [expRoll, setExpRoll] = useState('Sortie association');
  const [expKm, setExpKm] = useState('');
  const [expChecks, setExpChecks] = useState([]);
  const [expNote, setExpNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // filtres
  const [anomFilter, setAnomFilter] = useState('OPEN');
  const [usageSince, setUsageSince] = useState('');
  const [usageDriver, setUsageDriver] = useState('');
  // hors-ligne
  const [queue, setQueue] = useState(() => loadQueue(parc));
  const queueRef = useRef(queue);
  const flushing = useRef(false);
  const flushRef = useRef(() => {});
  const [reloadKey, setReloadKey] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);

  // auth form (matricule) for fallback
  const [inputMatricule, setInputMatricule] = useState(matricule || "");
  const [authLoading, setAuthLoading] = useState(false);

  // members for passage modal
  const [members, setMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [guestFirstName, setGuestFirstName] = useState("");
  const [guestLastName, setGuestLastName] = useState("");
  // arrival/departure & actions
  const [arrDate, setArrDate] = useState("");
  const [arrTime, setArrTime] = useState("");
  const [arrLieu, setArrLieu] = useState("");
  const [depDate, setDepDate] = useState("");
  const [depTime, setDepTime] = useState("");
  const [actionsText, setActionsText] = useState("");
  const [kilometrage, setKilometrage] = useState("");
  const [arrLoc, setArrLoc] = useState(null);
  const [depLoc, setDepLoc] = useState(null);

  // Ongoing pointage tracking
  const currentUsageKey = `rbe_current_usage_${parc}`;
  const [currentUsageId, setCurrentUsageId] = useState(() => {
    const raw = localStorage.getItem(currentUsageKey);
    return raw ? JSON.parse(raw) : null;
  });

  const setCurrentUsage = (idOrNull) => {
    setCurrentUsageId(idOrNull);
    if (idOrNull) localStorage.setItem(currentUsageKey, JSON.stringify(idOrNull));
    else localStorage.removeItem(currentUsageKey);
  };

  // Helper: geolocation
  const getGeo = () => new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy
      }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  });

  // When opening the passage modal, prefill arrival time and ask location
  useEffect(() => {
    if (showPassage && !finishMode) {
      const now = new Date();
      setArrDate(now.toISOString().slice(0,10));
      setArrTime(now.toTimeString().slice(0,5));
      getGeo().then(setArrLoc);
    }
    if (showPassage && finishMode) {
      const now = new Date();
      setDepDate(now.toISOString().slice(0,10));
      setDepTime(now.toTimeString().slice(0,5));
      getGeo().then(setDepLoc);
    }
    if (!showPassage) {
      setFinishMode(false);
    }
  }, [showPassage, finishMode]);

  const loadMembers = async () => {
    if (!authToken) return; // need JWT
    try {
      setMembersLoading(true);
      const urls = buildCandidates(`${(import.meta.env.VITE_API_PREFIX || localStorage.getItem('rbe_api_prefix') || 'api').replace(/^\/+/,'')}/members?limit=500`);
      const data = await fetchJsonFirst(urls, { headers: { Authorization: `Bearer ${authToken}` } });
      setMembers(Array.isArray(data?.members) ? data.members : []);
    } catch (e) {
      setMembers([]);
    } finally {
      setMembersLoading(false);
    }
  };

  // headers to use for API calls (token preferred)
  const headersFor = (t = token, useMatricule = matricule) => {
    const h = { "Content-Type": "application/json" };
    if (t) h["x-qr-token"] = t;
    else if (useMatricule) h["x-user-matricule"] = useMatricule;
    // If user is logged in with standard credentials, include JWT too
    if (authToken) h["Authorization"] = `Bearer ${authToken}`;
    return h;
  };

  // fetch vehicle + related data
  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        setLoading(true);
        const h = headersFor(token);
        const basePath = getVehiclesPath();
        const vehUrls = buildCandidates(`${basePath}/${encodeURIComponent(parc)}`);
  // Server expects "reports" for vehicle-specific events
  const evUrls = buildCandidates(`${basePath}/${encodeURIComponent(parc)}/reports`);
        const usUrls = buildCandidates(`${basePath}/${encodeURIComponent(parc)}/usages`);
        const [rv, re, ru] = await Promise.all([
          fetchJsonFirst(vehUrls, { headers: h }),
          fetchJsonFirst(evUrls, { headers: h }).catch(() => []),
          fetchJsonFirst(usUrls, { headers: h }).catch(() => []),
        ]);
        if (stop) return;
        setVeh(rv);
        // Anomalies et événements : le détail structuré est dans filesMeta
        const normalizedEvents = Array.isArray(re) ? re.map(normalizeReport) : [];
        const pendingReports = queueRef.current.filter((q) => q.type === 'report').map((q) => normalizeReport({
          id: q.tempId, description: q.body.description, filesMeta: q.body.meta, createdAt: q.at, pending: true
        }));
        setEvents([...pendingReports, ...normalizedEvents]);
        setUsages(Array.isArray(ru) ? ru : []);
      } catch (err) {
        // token invalid or other error — clear vehicle so user must auth
        console.warn("fetch vehicle failed:", err);
        // Only clear veh if we have no fallback auth (matricule from UserContext)
        if (!authToken && !matricule) {
          setVeh(null);
        }
        setEvents([]);
        setUsages([]);
      } finally {
        if (!stop) setLoading(false);
      }
    })();
    return () => { stop = true; };
  }, [parc, token, matricule, reloadKey]);

  const onAuthenticate = async (e) => {
    e?.preventDefault?.();
    if (!inputMatricule?.trim()) return toast({ status: "warning", title: "Matricule requis" });
    try {
      setAuthLoading(true);
      // Store matricule in context — this will trigger useEffect to refetch
      const trimmedMatricule = inputMatricule.trim();
      setMatricule(trimmedMatricule);
      sessionStorage.setItem('rbe_mobile_matricule', trimmedMatricule);
      setToken(""); // ensure using matricule from context
      toast({ status: "success", title: "Connecté", description: trimmedMatricule });
      // useEffect will handle refetch automatically when matricule changes
    } catch (err) {
      toast({ status: "error", title: "Erreur", description: err.message });
    } finally {
      setAuthLoading(false);
    }
  };

  // --- Envoi avec file d'attente hors-ligne -------------------------------
  const persistQueue = (items) => {
    queueRef.current = items;
    setQueue(items);
    saveQueue(parc, items);
  };

  const apiSend = async (path, method, body) => {
    const [url] = buildCandidates(`${getVehiclesPath()}/${encodeURIComponent(parc)}/${path}`);
    const r = await fetch(url, { method, headers: headersFor(), body: JSON.stringify(body) });
    if (!r.ok) {
      const err = await r.json().catch(() => ({ error: 'err' }));
      throw new Error(err?.error || r.statusText || "Erreur");
    }
    return r.json();
  };

  const byName = [prenom, nom].filter(Boolean).join(' ').trim() || matricule || '';

  const postReport = async ({ description, meta }) => {
    try {
      const j = await apiSend('reports', 'POST', { description, meta });
      setEvents(prev => [normalizeReport(j), ...prev]);
      return j;
    } catch (e) {
      if (!isNetworkError(e)) throw e;
      const tempId = `tmp-${Date.now()}`;
      const at = new Date().toISOString();
      persistQueue([...queueRef.current, { type: 'report', tempId, at, body: { description, meta } }]);
      setEvents(prev => [normalizeReport({ id: tempId, description, filesMeta: meta, createdAt: at, pending: true }), ...prev]);
      toast({ status: 'info', title: 'Enregistré hors-ligne', description: 'Envoi automatique dès le retour du réseau.' });
      return null;
    }
  };

  const postUsage = async (payload) => {
    try {
      const j = await apiSend('usages', 'POST', payload);
      setUsages(prev => [j, ...prev]);
      return j;
    } catch (e) {
      if (!isNetworkError(e)) {
        toast({ status: "error", title: "Impossible d'ajouter l'usage", description: String(e.message) });
        throw e;
      }
      const tempId = `tmp-${Date.now()}`;
      persistQueue([...queueRef.current, { type: 'usage-start', tempId, at: new Date().toISOString(), body: payload }]);
      const local = {
        id: tempId, parc, startedAt: payload.startedAt, pending: true,
        conducteur: [payload.initiateur?.prenom, payload.initiateur?.nom].filter(Boolean).join(' ') || 'Conducteur',
        note: JSON.stringify({ rawNote: payload.note || '', extra: { km: payload.km } })
      };
      setUsages(prev => [local, ...prev]);
      toast({ status: 'info', title: 'Pointage enregistré hors-ligne', description: 'Envoi automatique dès le retour du réseau.' });
      return local;
    }
  };

  const updateUsage = async (id, payload) => {
    const queued = String(id).startsWith('tmp-');
    try {
      if (queued) throw new TypeError('usage pas encore synchronisé');
      const j = await apiSend(`usages/${encodeURIComponent(id)}/end`, 'POST', payload);
      setUsages(prev => prev.map(u => u.id === j.id ? j : u));
      return j;
    } catch (e) {
      if (!isNetworkError(e)) {
        toast({ status: "error", title: "Impossible de mettre à jour l'usage", description: String(e.message) });
        throw e;
      }
      persistQueue([...queueRef.current, { type: 'usage-end', usageRef: id, at: new Date().toISOString(), body: payload }]);
      setUsages(prev => prev.map(u => u.id === id ? { ...u, endedAt: payload.endedAt, pending: true } : u));
      toast({ status: 'info', title: 'Fin de pointage enregistrée hors-ligne', description: 'Envoi automatique dès le retour du réseau.' });
      return null;
    }
  };

  const updateReportStatus = async (id, status) => {
    if (String(id).startsWith('tmp-')) {
      toast({ status: 'warning', title: 'Anomalie en attente de synchro', description: 'Réessayez une fois envoyée.' });
      return;
    }
    try {
      const j = await apiSend(`reports/${encodeURIComponent(id)}`, 'PATCH', { status, by: byName });
      setEvents(prev => prev.map(ev => ev.id === j.id ? normalizeReport(j) : ev));
      toast({ status: 'success', title: `Anomalie : ${ANOMALY_STATUSES[status].label.toLowerCase()}` });
    } catch (e) {
      toast({ status: 'error', title: 'Mise à jour impossible', description: isNetworkError(e) ? 'Connexion requise.' : String(e.message) });
    }
  };

  const flushQueue = async () => {
    if (flushing.current || !queueRef.current.length || !navigator.onLine) return;
    flushing.current = true;
    let sent = 0;
    try {
      while (queueRef.current.length) {
        const item = queueRef.current[0];
        let rest = queueRef.current.slice(1);
        try {
          if (item.type === 'report') {
            await apiSend('reports', 'POST', item.body);
          } else if (item.type === 'usage-start') {
            const saved = await apiSend('usages', 'POST', item.body);
            rest = rest.map((q) => q.usageRef === item.tempId ? { ...q, usageRef: saved.id } : q);
            if (localStorage.getItem(currentUsageKey) === JSON.stringify(item.tempId)) setCurrentUsage(saved.id);
          } else if (item.type === 'usage-end') {
            await apiSend(`usages/${encodeURIComponent(item.usageRef)}/end`, 'POST', item.body);
          }
          sent += 1;
        } catch (e) {
          if (isNetworkError(e)) break;
          console.warn('Élément de la file abandonné :', e.message);
        }
        persistQueue(rest);
      }
    } finally {
      flushing.current = false;
    }
    if (sent) {
      toast({ status: 'success', title: `${sent} élément(s) synchronisé(s)` });
      setReloadKey((k) => k + 1);
    }
  };
  flushRef.current = flushQueue;

  useEffect(() => {
    const goOnline = () => { setOnline(true); flushRef.current(); };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    flushRef.current();
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Position GPS jointe à l'anomalie
  useEffect(() => {
    if (showAnomaly) getGeo().then(setAnomGeo);
  }, [showAnomaly]);

  const addPhotos = async (event, setter, current) => {
    const files = Array.from(event.target.files || []).slice(0, Math.max(0, 3 - current.length));
    event.target.value = '';
    try {
      const images = await Promise.all(files.map((f) => compressImage(f)));
      setter([...current, ...images].slice(0, 3));
    } catch (e) {
      toast({ status: 'error', title: 'Photo', description: e.message });
    }
  };

  const submitAnomaly = async () => {
    if (!anomNote.trim() && !anomPhotos.length) return toast({ status: 'warning', title: 'Décrivez l\'anomalie ou ajoutez une photo' });
    setSubmitting(true);
    try {
      await postReport({
        description: `Anomalie: ${anomCategory}${anomNote.trim() ? `: ${anomNote.trim()}` : ''}`,
        meta: {
          kind: 'ANOMALIE', title: `Anomalie: ${anomCategory}`, category: anomCategory, severity: anomSeverity,
          status: 'OUVERTE', location: anomLocation.trim(), note: anomNote.trim(), photos: anomPhotos,
          geo: anomGeo, by: byName, history: []
        }
      });
      toast({ status: 'success', title: 'Anomalie signalée' });
      setShowAnomaly(false);
      setAnomLocation(''); setAnomNote(''); setAnomPhotos([]); setAnomSeverity('A_TRAITER');
    } catch (e) {
      toast({ status: 'error', title: 'Impossible de signaler', description: String(e.message) });
    } finally {
      setSubmitting(false);
    }
  };

  const submitEvent = async () => {
    setSubmitting(true);
    try {
      await postReport({
        description: evtNote.trim() ? `${evtType}: ${evtNote.trim()}` : evtType,
        meta: { kind: 'EVENEMENT', title: evtType, note: evtNote.trim(), photos: evtPhotos, by: byName }
      });
      toast({ status: 'success', title: 'Événement ajouté' });
      setShowEvent(false);
      setEvtNote(''); setEvtPhotos([]);
    } catch (e) {
      toast({ status: 'error', title: 'Impossible d\'ajouter l\'événement', description: String(e.message) });
    } finally {
      setSubmitting(false);
    }
  };

  // Dernier kilométrage connu (début ou fin de pointage) pour contrôler la saisie
  const usageKms = usages.map(parseUsage);
  const opState = operationalState(events);
  const lastUsageDate = usages.reduce((max, u) => (u.startedAt && (!max || u.startedAt > max) ? u.startedAt : max), null);
  const lastKm = usageKms.reduce((max, u) => Math.max(max, u.km || 0, u.extra?.kmEnd || 0), 0) || null;
  const currentUsage = usages.find((u) => String(u.id) === String(currentUsageId));
  const currentStartKm = currentUsage ? parseUsage(currentUsage).km : null;
  const kmWarning = (() => {
    const km = Number(expKm);
    if (!km) return '';
    const ref = showExpress === 'end' ? (currentStartKm || lastKm) : lastKm;
    if (!ref) return '';
    if (km < ref) return `Inférieur au dernier relevé (${ref} km). Vérifiez la saisie.`;
    if (km - ref > (showExpress === 'end' ? 1000 : 1500)) return `Écart de ${km - ref} km depuis le dernier relevé (${ref} km). Vérifiez la saisie.`;
    return '';
  })();

  const openExpress = (mode) => {
    setExpKm(''); setExpNote(''); setExpChecks([]);
    setShowExpress(mode);
  };

  const submitExpress = async () => {
    setSubmitting(true);
    const now = new Date().toISOString();
    const km = Number(expKm) || null;
    try {
      if (showExpress === 'start') {
        const created = await postUsage({
          startedAt: now,
          initiateur: { prenom: prenom || '', nom: nom || '', roles: roles || [], matricule: matricule || '' },
          note: [`Roulage: ${expRoll}`, km ? `Km: ${km}` : '', expChecks.length ? `Contrôle départ: ${expChecks.length}/${CHECKLIST.length}` : 'Contrôle départ: non fait'].filter(Boolean).join('\n'),
          km, rollType: expRoll, checklist: expChecks
        });
        setCurrentUsage(created?.id || null);
        toast({ status: 'success', title: 'Prise de service enregistrée' });
      } else {
        if (!currentUsageId) throw new Error('Aucun pointage en cours');
        await updateUsage(currentUsageId, {
          endedAt: now,
          note: [expNote.trim() ? `Actions:\n${expNote.trim()}` : '', km ? `Km fin: ${km}` : 'Fin de service'].filter(Boolean).join('\n'),
          kmEnd: km
        });
        setCurrentUsage(null);
        toast({ status: 'success', title: 'Fin de service enregistrée' });
      }
      setShowExpress(null);
    } catch (e) {
      toast({ status: 'error', title: 'Enregistrement impossible', description: String(e.message) });
    } finally {
      setSubmitting(false);
    }
  };

  // If loading show spinner, if no vehicle and no token -> show authentication form (matricule)
  if (loading) return <Center minH="100vh"><Spinner size="lg" color="blue.500" /></Center>;

  return (
    <Box bg="gray.100" minH="100vh" pb={{ base: 6, md: 8 }}>
      {loading && !veh ? (
        <Container maxW="md" py={12}>
          <VStack spacing={4} justify="center" h="60vh">
            <Spinner size="lg" color="blue.400" />
            <Text>Chargement des données du véhicule...</Text>
          </VStack>
        </Container>
      ) : (!veh && !authToken && !matricule) ? (
        <Container maxW="md" py={8}>
          <Box textAlign="center" py={8}>
            <Heading size="lg" mb={4}>🔐 Accès restreint</Heading>
            <Text fontSize="sm" opacity={0.8} mb={8}>
              Ce carnet est accessible uniquement via le QR code du véhicule ou après authentification.
            </Text>

            <Box as="form" onSubmit={onAuthenticate} bg="white" p={6} borderRadius="lg" boxShadow="sm">
              <VStack spacing={4}>
                <FormControl>
                  <FormLabel fontWeight="bold">Votre matricule</FormLabel>
                  <Input 
                    size="lg"
                    value={inputMatricule} 
                    onChange={e => setInputMatricule(e.target.value)} 
                    placeholder="ex: w.belaidi"
                    autoFocus
                  />
                </FormControl>
                <Button 
                  colorScheme="blue" 
                  onClick={onAuthenticate} 
                  isLoading={authLoading}
                  w="full"
                  size="lg"
                >
                  Se connecter
                </Button>
                <Button variant="ghost" onClick={() => nav(-1)} w="full">
                  Retour
                </Button>
              </VStack>
            </Box>

            <Text mt={6} fontSize="xs" opacity={0.6}>
              💡 Astuce : scannez le QR code sur le véhicule pour accéder sans authentification.
            </Text>
          </Box>
        </Container>
      ) : (
        <Container maxW="md" py={{ base: 3, md: 5 }}>
          {veh ? (
            <Box mb={4} bg="rbe.800" color="white" px={{ base: 4, md: 5 }} py={4} borderRadius="md" borderLeft="4px solid" borderColor="rbe.500" boxShadow="md">
              <HStack justify="space-between" align="start" spacing={4}>
                <VStack align="start" spacing={1} minW={0} flex={1}>
                  <Text fontSize="xs" color="whiteAlpha.700" fontWeight="bold" letterSpacing="0.08em">CARNET DE POINTAGE</Text>
                  <Heading size="md" noOfLines={2}>{veh.modele || `Véhicule ${parc}`}</Heading>
                  {veh.immat && <Text fontSize="sm" color="whiteAlpha.900">{veh.immat}</Text>}
                </VStack>
                <Badge bg="white" color="rbe.800" fontSize="sm" px={3} py={1} borderRadius="sm">PARC {parc}</Badge>
              </HStack>
              <HStack mt={4} pt={3} borderTopWidth="1px" borderColor="whiteAlpha.300" spacing={2} flexWrap="wrap">
                <Badge colorScheme={opState.color} fontSize="sm" px={3} py={1} borderRadius="sm">{opState.label}</Badge>
                {opState.count > 0 && <Text fontSize="xs" color="whiteAlpha.800">{opState.count} anomalie(s) ouverte(s)</Text>}
                {(!online || queue.length > 0) && (
                  <Badge colorScheme="yellow" borderRadius="sm"><HStack spacing={1}><Icon as={FiWifiOff} /><span>{online ? `En attente de synchro (${queue.length})` : `Hors-ligne${queue.length ? ` · ${queue.length} en attente` : ''}`}</span></HStack></Badge>
                )}
              </HStack>
              <HStack mt={2} spacing={2}>
                <Icon as={FiMapPin} color="rbe.200" />
                <Text fontSize="xs" color="whiteAlpha.800">
                  {veh.etat ? `Préservation : ${veh.etat} · ` : ''}{lastUsageDate ? `Dernier pointage : ${new Date(lastUsageDate).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Aucun pointage'}
                </Text>
              </HStack>
            </Box>
          ) : (
            <Box mb={4} bg="red.50" borderLeft="4px solid" borderColor="red.500" p={4} borderRadius="md">
              <HStack align="start" spacing={3}><Icon as={FiAlertTriangle} color="red.500" boxSize={5} /><VStack align="start" spacing={1}><Text fontWeight="bold" color="red.800">Véhicule indisponible</Text><Text fontSize="sm">Impossible de charger le véhicule. Vérifiez votre connexion.</Text><Button mt={2} size="sm" colorScheme="red" onClick={() => window.location.reload()}>Réessayer</Button></VStack></HStack>
            </Box>
          )}

          {currentUsageId && (
          <Box mb={4} bg="white" borderWidth="1px" borderColor="green.200" borderRadius="md" overflow="hidden" boxShadow="sm">
            <HStack px={4} py={3} bg="green.50" justify="space-between">
              <HStack spacing={2}><Icon as={FiCheckCircle} color="green.600" /><Text fontSize="sm" fontWeight="bold" color="green.800">Pointage en cours</Text></HStack>
              <Badge colorScheme="green" borderRadius="sm">ACTIF</Badge>
            </HStack>
            <Button colorScheme="green" size="lg" w="full" borderRadius={0} leftIcon={<FiStopCircle />} onClick={() => openExpress('end')} fontSize="md" py={7}>
              Fin de service
            </Button>
            <Button variant="link" size="xs" w="full" py={2} onClick={() => { setFinishMode(true); setShowPassage(true); }}>Pointage détaillé (participants, actions, GPS)</Button>
          </Box>
          )}

          {!currentUsageId && (
            <Box mb={4}>
              <Button colorScheme="green" size="lg" w="full" leftIcon={<FiPlay />} onClick={() => openExpress('start')} py={7}>Prise de service</Button>
              <Button variant="link" size="xs" w="full" mt={2} onClick={() => { setFinishMode(false); setShowPassage(true); }}>Pointage détaillé (participants, invités…)</Button>
            </Box>
          )}

          <SimpleGrid columns={2} spacing={3} mb={5}>
            <Button minH="76px" colorScheme="red" variant="outline" leftIcon={<FiAlertTriangle />} onClick={() => setShowAnomaly(true)} whiteSpace="normal">Signaler une anomalie</Button>
            <Button minH="76px" colorScheme="blue" variant="outline" leftIcon={<FiClipboard />} onClick={() => setShowEvent(true)} whiteSpace="normal">Ajouter un événement</Button>
          </SimpleGrid>

          <Tabs index={activeTab} onChange={setActiveTab} variant="enclosed" colorScheme="rbe" bg="white" borderRadius="md" boxShadow="sm" overflow="hidden">
            <TabList mb={0} display="grid" gridTemplateColumns="repeat(3, minmax(0, 1fr))" borderBottomWidth="1px">
              <Tab>Vue d'ensemble</Tab>
              <Tab>Pointages</Tab>
              <Tab>Anomalies</Tab>
            </TabList>

            <TabPanels>
              {/* Onglet 1: Vue d'ensemble */}
              <TabPanel>
                <VStack spacing={4} align="stretch">
                  {/* Derniers événements */}
                  <Card bg="white" boxShadow="sm">
                    <CardBody>
                      <Heading size="sm" mb={4}>📋 Événements récents</Heading>
                      <Divider mb={4} />
                      <VStack spacing={3} align="stretch">
                        {events.length === 0 ? (
                          <Text fontSize="sm" color="gray.500" textAlign="center" py={4}>
                            Aucun événement
                          </Text>
                        ) : (
                          events.slice(0, 5).map(ev => (
                            <Box key={ev.id} p={3} bg="gray.50" borderRadius="md" borderLeft="4px solid #3182ce">
                              <HStack justify="space-between" mb={1}>
                                <Text fontWeight="bold" fontSize="sm">{ev.type}</Text>
                                <Text fontSize="xs" color="gray.500">
                                  {new Date(ev.date).toLocaleDateString()}
                                </Text>
                              </HStack>
                              {ev.note && <Text fontSize="sm" mt={2}>{ev.note}</Text>}
                              <Text fontSize="xs" color="gray.600" mt={2}>
                                Par {ev.createdBy || '—'}
                              </Text>
                            </Box>
                          ))
                        )}
                        {events.length > 5 && (
                          <Text fontSize="xs" color="gray.500" textAlign="center" pt={2}>
                            +{events.length - 5} autre(s) événement(s)
                          </Text>
                        )}
                      </VStack>
                    </CardBody>
                  </Card>

                  {/* Derniers passages */}
                  <Card bg="white" boxShadow="sm">
                    <CardBody>
                      <Heading size="sm" mb={4}>🚦 Passages récents</Heading>
                      <Divider mb={4} />
                      <VStack spacing={3} align="stretch">
                        {usages.length === 0 ? (
                          <Text fontSize="sm" color="gray.500" textAlign="center" py={4}>
                            Aucun passage
                          </Text>
                        ) : (
                          usages.slice(0, 5).map(u => (
                            <Box key={u.id} p={3} bg="gray.50" borderRadius="md" borderLeft="4px solid #ed8936">
                              <HStack justify="space-between" mb={1}>
                                <Text fontWeight="bold" fontSize="sm">{u.conducteur || 'Conducteur'}</Text>
                                <Text fontSize="xs" color="gray.500">
                                  {u.startedAt ? new Date(u.startedAt).toLocaleDateString() : '—'}
                                </Text>
                              </HStack>
                              {u.participants && (
                                <Text fontSize="xs" color="gray.600" mt={1}>
                                  👥 {u.participants}
                                </Text>
                              )}
                              {parseUsage(u).text && <Text fontSize="xs" mt={2} color="gray.700" whiteSpace="pre-wrap" noOfLines={3}>{parseUsage(u).text}</Text>}
                            </Box>
                          ))
                        )}
                        {usages.length > 5 && (
                          <Text fontSize="xs" color="gray.500" textAlign="center" pt={2}>
                            +{usages.length - 5} autre(s) passage(s)
                          </Text>
                        )}
                      </VStack>
                    </CardBody>
                  </Card>
                </VStack>
              </TabPanel>

              {/* Onglet 2: Pointages */}
              <TabPanel>
                <Card bg="white" boxShadow="sm">
                  <CardBody>
                    <Heading size="sm" mb={4}>📊 Historique des pointages</Heading>
                    <Divider mb={3} />
                    <HStack spacing={2} mb={4}>
                      <Input size="sm" type="date" value={usageSince} onChange={(e) => setUsageSince(e.target.value)} aria-label="Depuis le" />
                      <Select size="sm" value={usageDriver} onChange={(e) => setUsageDriver(e.target.value)}>
                        <option value="">Tous les conducteurs</option>
                        {[...new Set(usages.map((u) => u.conducteur).filter(Boolean))].map((d) => <option key={d} value={d}>{d}</option>)}
                      </Select>
                    </HStack>
                    <VStack spacing={3} align="stretch">
                      {usages.length === 0 ? (
                        <Text fontSize="sm" color="gray.500" textAlign="center" py={8}>
                          Aucun pointage enregistré
                        </Text>
                      ) : (
                        usages
                          .filter((u) => (!usageSince || (u.startedAt && u.startedAt.slice(0, 10) >= usageSince)) && (!usageDriver || u.conducteur === usageDriver))
                          .map(u => (
                          <Box key={u.id} p={4} bg="gray.50" borderRadius="md" borderLeft="4px solid #ed8936">
                            <HStack justify="space-between" mb={2}>
                              <VStack align="start" spacing={1} flex={1}>
                                <Text fontWeight="bold" fontSize="sm">{u.conducteur || 'Conducteur'}</Text>
                                <Text fontSize="xs" color="gray.600">
                                  {u.startedAt ? new Date(u.startedAt).toLocaleDateString('fr-FR', { weekday: 'short', year: 'numeric', month: 'long', day: 'numeric' }) : '—'}
                                </Text>
                              </VStack>
                              {u.pending && <Badge colorScheme="yellow" fontSize="xs">En attente</Badge>}
                              {u.startedAt && (
                                <Badge colorScheme="orange" fontSize="xs">
                                  {new Date(u.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                </Badge>
                              )}
                            </HStack>
                            
                            {u.participants && (
                              <Text fontSize="xs" color="gray.600" mb={2}>
                                👥 Participants: {u.participants}
                              </Text>
                            )}
                            
                            {(parseUsage(u).km || parseUsage(u).extra.kmEnd) && (
                              <Text fontSize="xs" color="gray.700" mb={1}>
                                🛣️ {parseUsage(u).km ? `${parseUsage(u).km} km` : '—'}{parseUsage(u).extra.kmEnd ? ` → ${parseUsage(u).extra.kmEnd} km` : ''}
                              </Text>
                            )}
                            {parseUsage(u).text && (
                              <Box bg="white" p={2} borderRadius="sm" mt={2} borderLeft="2px solid #cbd5e0">
                                <Text fontSize="xs" color="gray.700" whiteSpace="pre-wrap">{parseUsage(u).text}</Text>
                              </Box>
                            )}

                            {u.endedAt && (
                              <Text fontSize="xs" color="green.600" mt={2}>
                                ✓ Terminé: {new Date(u.endedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                              </Text>
                            )}
                          </Box>
                        ))
                      )}
                    </VStack>
                  </CardBody>
                </Card>
              </TabPanel>

              {/* Onglet 3: Anomalies */}
              <TabPanel>
                <Card bg="white" boxShadow="sm">
                  <CardBody>
                    <Heading size="sm" mb={4}>⚠️ Anomalies signalées</Heading>
                    <ButtonGroup size="sm" isAttached variant="outline" mb={4} w="full">
                      {[['OPEN', 'Ouvertes'], ['DONE', 'Résolues'], ['ALL', 'Toutes']].map(([k, l]) => (
                        <Button key={k} flex={1} colorScheme={anomFilter === k ? 'rbe' : 'gray'} variant={anomFilter === k ? 'solid' : 'outline'} onClick={() => setAnomFilter(k)}>{l}</Button>
                      ))}
                    </ButtonGroup>
                    <VStack spacing={3} align="stretch">
                      {(() => {
                        const anomalies = events.filter(ev => ev.kind === 'ANOMALIE' && (anomFilter === 'ALL' || (anomFilter === 'OPEN') === (ev.status !== 'RESOLUE')));
                        return anomalies.length === 0 ? (
                          <Text fontSize="sm" color="gray.500" textAlign="center" py={8}>
                            Aucune anomalie
                          </Text>
                        ) : (
                          anomalies.map(anom => (
                            <Box key={anom.id} p={4} bg="gray.50" borderRadius="md" borderLeft="4px solid" borderColor={`${SEVERITIES[anom.severity]?.color || 'gray'}.400`}>
                              <HStack justify="space-between" align="start" mb={2}>
                                <VStack align="start" spacing={1} flex={1}>
                                  <Text fontWeight="bold" fontSize="sm">{anom.category || anom.type}</Text>
                                  <Text fontSize="xs" color="gray.600">
                                    {new Date(anom.date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
                                  </Text>
                                </VStack>
                                <VStack spacing={1} align="end">
                                  <Badge colorScheme={SEVERITIES[anom.severity]?.color || 'gray'}>{SEVERITIES[anom.severity]?.short || anom.severity}</Badge>
                                  <Badge colorScheme={anom.pending ? 'yellow' : ANOMALY_STATUSES[anom.status]?.color}>{anom.pending ? 'En attente' : ANOMALY_STATUSES[anom.status]?.label}</Badge>
                                </VStack>
                              </HStack>
                              {anom.location && <Text fontSize="xs" color="gray.700">📍 {anom.location}</Text>}
                              {anom.note && (
                                <Box bg="white" p={2} borderRadius="sm" mt={2} borderLeft="2px solid #cbd5e0">
                                  <Text fontSize="xs" color="gray.700" whiteSpace="pre-wrap">{anom.note}</Text>
                                </Box>
                              )}
                              {anom.photos.length > 0 && (
                                <HStack mt={2} spacing={2} flexWrap="wrap">
                                  {anom.photos.map((p, i) => (
                                    <a key={i} href={p} target="_blank" rel="noreferrer"><Image src={p} boxSize="64px" objectFit="cover" borderRadius="md" /></a>
                                  ))}
                                </HStack>
                              )}
                              <Text fontSize="xs" color="gray.600" mt={2}>
                                Signalé par: {anom.createdBy || '—'}
                              </Text>
                              {anom.history.length > 0 && (
                                <VStack align="stretch" spacing={0} mt={1}>
                                  {anom.history.map((h, i) => (
                                    <Text key={i} fontSize="xs" color="gray.500">
                                      {new Date(h.at).toLocaleDateString('fr-FR')} · {ANOMALY_STATUSES[h.status]?.label || h.status}{h.by ? ` (${h.by})` : ''}{h.note ? ` — ${h.note}` : ''}
                                    </Text>
                                  ))}
                                </VStack>
                              )}
                              {!anom.pending && (
                                <HStack mt={3} spacing={2}>
                                  {Object.entries(ANOMALY_STATUSES).filter(([k]) => k !== anom.status).map(([k, s]) => (
                                    <Button key={k} size="xs" colorScheme={s.color} variant="outline" onClick={() => updateReportStatus(anom.id, k)}>
                                      {k === 'RESOLUE' ? 'Marquer résolue' : k === 'EN_COURS' ? 'En cours' : 'Rouvrir'}
                                    </Button>
                                  ))}
                                </HStack>
                              )}
                            </Box>
                          ))
                        );
                      })()}
                    </VStack>
                  </CardBody>
                </Card>
              </TabPanel>
            </TabPanels>
          </Tabs>
        </Container>
      )}

      {/* Modals */}

      {/* Anomaly modal */}
      <Modal isOpen={showAnomaly} onClose={() => setShowAnomaly(false)} isCentered>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Signaler une anomalie</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={3} align="stretch">
              <Text fontSize="sm" opacity={0.8}>
                Véhicule : <b>{veh?.parc}</b> {veh?.immat ? `· ${veh.immat}` : ""}
              </Text>
              <FormControl>
                <FormLabel>Catégorie</FormLabel>
                <Select value={anomCategory} onChange={(e) => setAnomCategory(e.target.value)}>
                  {ANOMALY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
              </FormControl>
              <FormControl>
                <FormLabel>Criticité</FormLabel>
                <VStack align="stretch" spacing={2}>
                  {Object.entries(SEVERITIES).map(([k, s]) => (
                    <Button key={k} size="sm" justifyContent="flex-start" whiteSpace="normal" h="auto" py={2}
                      colorScheme={s.color} variant={anomSeverity === k ? 'solid' : 'outline'} onClick={() => setAnomSeverity(k)}>
                      {s.label}
                    </Button>
                  ))}
                </VStack>
              </FormControl>
              <FormControl>
                <FormLabel>Localisation précise</FormLabel>
                <Input value={anomLocation} onChange={(e) => setAnomLocation(e.target.value)} placeholder="ex: porte avant, soute gauche…" />
              </FormControl>
              <FormControl>
                <FormLabel>Description</FormLabel>
                <Textarea value={anomNote} onChange={(e) => setAnomNote(e.target.value)} placeholder="Décris l'anomalie..." />
              </FormControl>
              <PhotoPicker label="Photos (3 max)" photos={anomPhotos} onAdd={(e) => addPhotos(e, setAnomPhotos, anomPhotos)} onRemove={(i) => setAnomPhotos(anomPhotos.filter((_, k) => k !== i))} />
              {anomGeo && <Text fontSize="xs" color="gray.500">📍 Position jointe (±{Math.round(anomGeo.accuracy || 0)} m)</Text>}
            </VStack>
          </ModalBody>

          <ModalFooter>
            <Button variant="ghost" onClick={() => setShowAnomaly(false)}>Annuler</Button>
            <Button colorScheme="red" isLoading={submitting} onClick={submitAnomaly}>Signaler</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Passage modal */}
      <Modal isOpen={showPassage} onClose={() => setShowPassage(false)} isCentered onOverlayClick={() => {}}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>{finishMode ? 'Terminer le pointage' : 'Démarrer un pointage'}</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={3} align="stretch">
              <Text fontSize="sm" opacity={0.8}>Véhicule : <b>{veh?.parc}</b> {veh?.immat ? `· ${veh.immat}` : ""}</Text>
              
              {/* Initiateur (auto-filled from logged-in user) */}
              <Box bg="blue.50" p={3} borderRadius="md" borderLeft="4px solid" borderLeftColor="blue.400">
                <Text fontSize="xs" fontWeight="bold" color="blue.700" mb={1}>INITIATEUR DU POINTAGE</Text>
                <Text fontSize="sm" fontWeight="bold">{prenom || nom ? `${prenom} ${nom}`.trim() : user?.email || 'Non identifié'}</Text>
                {roles && roles.length > 0 && (
                  <Text fontSize="xs" color="blue.600" mt={1}>Rôle: {roles.join(', ')}</Text>
                )}
              </Box>

              {!finishMode && (
                <>
                  <HStack>
                    <FormControl>
                      <FormLabel>Date d'arrivée</FormLabel>
                      <Input type="date" value={arrDate} onChange={(e)=>setArrDate(e.target.value)} />
                    </FormControl>
                    <FormControl>
                      <FormLabel>Heure d'arrivée</FormLabel>
                      <Input type="time" value={arrTime} onChange={(e)=>setArrTime(e.target.value)} />
                    </FormControl>
                  </HStack>
                  <FormControl>
                    <FormLabel>Lieu d'arrivée</FormLabel>
                    <Input 
                      placeholder="ex: Centre de Versailles, Dépôt ESSONNE" 
                      value={arrLieu} 
                      onChange={(e)=>setArrLieu(e.target.value)} 
                    />
                  </FormControl>
                  {arrLoc && <Text fontSize="sm" color="gray.600">📍 Arrivée GPS: {arrLoc.lat.toFixed(5)},{arrLoc.lng.toFixed(5)} (±{Math.round(arrLoc.accuracy)}m)</Text>}
                </>
              )}
              {finishMode && (
                <>
                  <HStack>
                    <FormControl>
                      <FormLabel>Date de sortie</FormLabel>
                      <Input type="date" value={depDate} onChange={(e)=>setDepDate(e.target.value)} />
                    </FormControl>
                    <FormControl>
                      <FormLabel>Heure de sortie</FormLabel>
                      <Input type="time" value={depTime} onChange={(e)=>setDepTime(e.target.value)} />
                    </FormControl>
                  </HStack>
                  {depLoc && <Text fontSize="sm" color="gray.600">📍 Sortie GPS: {depLoc.lat.toFixed(5)},{depLoc.lng.toFixed(5)} (±{Math.round(depLoc.accuracy)}m)</Text>}
                </>
              )}
              <FormControl>
                <FormLabel>Membres présents</FormLabel>
                <Input
                  placeholder="Rechercher un adhérent (nom, prénom, n°)"
                  value={memberSearch}
                  onChange={(e)=>setMemberSearch(e.target.value)}
                  onFocus={() => { if (members.length===0) loadMembers(); }}
                />
                <Box mt={2} maxH="180px" overflowY="auto" border="1px solid #eee" borderRadius="md" p={2}>
                  {membersLoading && <Center py={3}><Spinner size="sm"/></Center>}
                  {!membersLoading && members
                    .filter(m => {
                      if (!memberSearch.trim()) return true;
                      const q = memberSearch.toLowerCase();
                      return [m.firstName, m.lastName, m.memberNumber, m.email]
                        .filter(Boolean)
                        .some(v => String(v).toLowerCase().includes(q));
                    })
                    .slice(0, 50)
                    .map(m => {
                      const id = m.id;
                      const checked = selectedMemberIds.includes(id);
                      const label = `${m.lastName?.toUpperCase() || ''} ${m.firstName || ''}${m.memberNumber ? ` · ${m.memberNumber}` : ''}`.trim();
                      return (
                        <HStack key={id} py={1} spacing={3}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e)=>{
                              setSelectedMemberIds(prev => e.target.checked ? [...prev, id] : prev.filter(x=>x!==id));
                            }}
                          />
                          <Text fontSize="sm">{label}</Text>
                        </HStack>
                      );
                    })}
                  {!membersLoading && members.length===0 && (
                    <Text fontSize="sm" opacity={0.7}>Aucun adhérent chargé. Connectez-vous pour voir la liste.</Text>
                  )}
                </Box>
              </FormControl>
              <HStack>
                <FormControl>
                  <FormLabel>Invité - Prénom</FormLabel>
                  <Input value={guestFirstName} onChange={(e)=>setGuestFirstName(e.target.value)} placeholder="Prénom invité" />
                </FormControl>
                <FormControl>
                  <FormLabel>Invité - Nom</FormLabel>
                  <Input value={guestLastName} onChange={(e)=>setGuestLastName(e.target.value)} placeholder="Nom invité" />
                </FormControl>
              </HStack>
              <FormControl>
                <FormLabel>Relevé kilométrique</FormLabel>
                <Input 
                  type="number" 
                  placeholder="ex: 45230" 
                  value={kilometrage} 
                  onChange={(e)=>setKilometrage(e.target.value)} 
                />
              </FormControl>
              {finishMode && (
                <FormControl>
                  <FormLabel>Actions réalisées</FormLabel>
                  <Textarea value={actionsText} onChange={(e)=>setActionsText(e.target.value)} placeholder="Détaillez les actions réalisées pendant le passage" rows={4} />
                </FormControl>
              )}
            </VStack>
          </ModalBody>

          <ModalFooter>
            <Button variant="ghost" onClick={() => setShowPassage(false)}>Annuler</Button>
            <Button colorScheme={finishMode ? 'green' : 'orange'} onClick={async () => {
              // Build participants string from selected members + guest
              const selectedMembers = members.filter(m => selectedMemberIds.includes(m.id));
              const memberNames = selectedMembers.map(m => `${m.firstName || ''} ${m.lastName || ''}`.trim()).filter(Boolean);
              const guestName = (guestFirstName || guestLastName) ? `Invité: ${[guestFirstName, guestLastName].filter(Boolean).join(' ')}` : '';
              const participantsStr = [
                ...memberNames,
                guestName
              ].filter(Boolean).join('; ');
              const toISO = (d, t) => {
                if (!d && !t) return null;
                const date = d || new Date().toISOString().split('T')[0];
                const time = t || new Date().toTimeString().slice(0,5);
                // Build local datetime then convert to ISO
                const [yy,mm,dd] = date.split('-').map(Number);
                const [HH,MM] = time.split(':').map(Number);
                const dt = new Date(yy, (mm-1), dd, HH, MM, 0);
                return dt.toISOString();
              };
              const startedAtISO = toISO(arrDate, arrTime);
              const endedAtISO = depDate || depTime ? toISO(depDate, depTime) : null;
              try {
                if (!finishMode) {
                  // Start pointage
                  const arrivalNote = [
                    arrLieu ? `Lieu: ${arrLieu}` : '',
                    kilometrage ? `Km: ${kilometrage}` : '',
                    arrLoc ? `Arrivée GPS: ${arrLoc.lat?.toFixed(5)},${arrLoc.lng?.toFixed(5)} (±${Math.round(arrLoc.accuracy||0)}m)` : ''
                  ].filter(Boolean).join('\n');
                  const created = await postUsage({
                    startedAt: startedAtISO || new Date().toISOString(),
                    initiateur: {
                      prenom: prenom || '',
                      nom: nom || '',
                      roles: roles || [],
                      matricule: matricule || ''
                    },
                    participants: participantsStr || null,
                    note: arrivalNote || ''
                  });
                  setCurrentUsage(created?.id || null);
                  toast({ status: 'success', title: 'Pointage démarré' });
                } else {
                  // Finish pointage
                  if (!currentUsageId) throw new Error('Aucun pointage en cours');
                  const exitNote = depLoc ? `\nSortie GPS: ${depLoc.lat?.toFixed(5)},${depLoc.lng?.toFixed(5)} (±${Math.round(depLoc.accuracy||0)}m)` : '';
                  const actionsNote = actionsText ? `\nActions:\n${actionsText}` : '';
                  await updateUsage(currentUsageId, {
                    endedAt: endedAtISO || new Date().toISOString(),
                    participants: participantsStr || null,
                    note: `${actionsNote}${exitNote}`.trim()
                  });
                  setCurrentUsage(null);
                  toast({ status: 'success', title: 'Pointage terminé' });
                }
                setShowPassage(false);
                setSelectedMemberIds([]); setGuestFirstName(''); setGuestLastName(''); setMemberSearch('');
                setArrDate(''); setArrTime(''); setArrLieu(''); setDepDate(''); setDepTime(''); setActionsText(''); setKilometrage('');
                setArrLoc(null); setDepLoc(null);
              } catch {}
            }}>Signaler</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Generic event modal */}
      <Modal isOpen={showEvent} onClose={() => setShowEvent(false)} isCentered>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Ajouter un événement</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={3} align="stretch">
              <Text fontSize="sm" opacity={0.8}>Véhicule : <b>{veh?.parc}</b></Text>
              <FormControl>
                <FormLabel>Type</FormLabel>
                <Select value={evtType} onChange={(e) => setEvtType(e.target.value)}>
                  {EVENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
              </FormControl>
              <FormControl>
                <FormLabel>Note</FormLabel>
                <Textarea value={evtNote} onChange={(e) => setEvtNote(e.target.value)} placeholder="Détails (litres, montant, atelier…)" />
              </FormControl>
              <PhotoPicker label="Justificatif (ticket, facture…)" photos={evtPhotos} onAdd={(e) => addPhotos(e, setEvtPhotos, evtPhotos)} onRemove={(i) => setEvtPhotos(evtPhotos.filter((_, k) => k !== i))} />
            </VStack>
          </ModalBody>

          <ModalFooter>
            <Button variant="ghost" onClick={() => setShowEvent(false)}>Annuler</Button>
            <Button colorScheme="blue" isLoading={submitting} onClick={submitEvent}>Ajouter</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Express pointage modal */}
      <Modal isOpen={!!showExpress} onClose={() => setShowExpress(null)} isCentered scrollBehavior="inside">
        <ModalOverlay />
        <ModalContent mx={3}>
          <ModalHeader>{showExpress === 'end' ? 'Fin de service' : 'Prise de service'}</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={3} align="stretch">
              <Text fontSize="sm" color="gray.600">
                {byName || 'Conducteur'} · Parc {parc} · {new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
              </Text>
              {showExpress === 'start' && (
                <FormControl>
                  <FormLabel>Type de roulage</FormLabel>
                  <Select value={expRoll} onChange={(e) => setExpRoll(e.target.value)}>
                    {ROLL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </Select>
                </FormControl>
              )}
              <FormControl>
                <FormLabel>Kilométrage (optionnel)</FormLabel>
                <Input type="number" inputMode="numeric" value={expKm} onChange={(e) => setExpKm(e.target.value)} placeholder={lastKm ? `Dernier relevé : ${lastKm} km` : 'km'} />
                {kmWarning && <Text fontSize="xs" color="orange.600" mt={1}>⚠️ {kmWarning}</Text>}
              </FormControl>
              {showExpress === 'start' ? (
                <Box>
                  <Text fontSize="sm" fontWeight="bold" mb={2}>Contrôle avant départ</Text>
                  <VStack align="stretch" spacing={1}>
                    {CHECKLIST.map((c) => (
                      <Checkbox key={c} isChecked={expChecks.includes(c)} onChange={(e) => setExpChecks(e.target.checked ? [...expChecks, c] : expChecks.filter((x) => x !== c))}>
                        <Text fontSize="sm">{c}</Text>
                      </Checkbox>
                    ))}
                  </VStack>
                </Box>
              ) : (
                <FormControl>
                  <FormLabel>Actions réalisées (optionnel)</FormLabel>
                  <Textarea value={expNote} onChange={(e) => setExpNote(e.target.value)} />
                </FormControl>
              )}
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={() => setShowExpress(null)}>Annuler</Button>
            <Button colorScheme="green" isLoading={submitting} onClick={submitExpress}>Valider</Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </Box>
  );
}
