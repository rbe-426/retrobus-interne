/**
 * RétroMail - Interface mail intégrée avec connexion Infomaniak
 * Design cohérent avec le thème RBE/Trilogy
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Box, Flex, Heading, Text, Input, Spinner, Center, VStack, HStack, Button,
  SimpleGrid, Card, CardHeader, CardBody, IconButton, Badge, useToast, 
  Divider, Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, 
  ModalFooter, ModalCloseButton, FormControl, FormLabel, Textarea, Select,
  useDisclosure, Avatar, Menu, MenuButton, MenuList, MenuItem,
  Drawer, DrawerOverlay, DrawerContent, DrawerCloseButton, DrawerHeader, DrawerBody,
  Alert, AlertIcon, Checkbox,
  useColorModeValue, useBreakpointValue, Portal, Image, InputGroup, InputRightAddon, InputRightElement, Link
} from "@chakra-ui/react";
import { 
  FiMail, FiSend, FiTrash2, FiRefreshCw, FiSettings, 
  FiChevronLeft, FiPaperclip, FiEdit, FiInbox, FiArchive, 
  FiFolder, FiStar, FiCornerUpRight, FiCornerUpLeft, FiEye, FiEyeOff, FiDownload, FiShare2, FiX, FiFileText, FiMenu, FiMoreHorizontal, FiTag, FiUsers, FiLogOut
} from "react-icons/fi";
import { useUser } from "../context/UserContext.jsx";
import { fetchWithCSRF } from "../lib/csrfClient";
import { membersAPI } from "../api/members.js";
import { getAllTeamMembers } from "../services/teamService.js";
import ComposeModal from "../components/ComposeModal.jsx";
import { loadDrafts, saveDrafts } from "../lib/draftStore.js";
import { imageFileToDataUrl } from "../lib/imageTools.js";
import ImageCropper from "../components/ImageCropper.jsx";
import TemplateEditor from "../components/TemplateEditor.jsx";
import retromailLogo from '../assets/retromail/retromail_logo.png';
import retromailLoginLogo from '../assets/retromail/retromail_login.png';
import retromailMiniLogo from '../assets/retromail/retromail_blanc_mini.png';

// Production must use Vercel's same-origin /api rewrite so CSRF and credentials
// are not sent directly across origins to the Railway API.
const API = import.meta.env.PROD
  ? ''
  : (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

const parseMailRecipients = (value) => {
  if (Array.isArray(value)) {
    return value
      .flatMap((item) => parseMailRecipients(item))
      .filter(Boolean);
  }

  return String(value || '')
    .split(/[;,\n\r]+/)
    .map((recipient) => recipient.trim())
    .filter(Boolean);
};

const hasMailContent = (value) => String(value || '')
  .replace(/<[^>]*>/g, '')
  .replace(/&nbsp;/gi, ' ')
  .trim().length > 0;

const buildRbeEmail = (matricule) => {
  const localPart = String(matricule || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]*$/.test(localPart)
    ? `${localPart}@association-rbe.fr`
    : '';
};

const escapeHtml = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#039;');

const formatRbeDisplayName = (member, user) => {
  const firstName = String(member?.firstName || member?.prenom || user?.prenom || '').trim();
  const lastName = String(member?.lastName || member?.nom || user?.nom || '').trim().toUpperCase();
  const fullName = `${firstName} ${lastName}`.trim();
  return fullName ? `RBE - ${fullName}` : 'RBE';
};

const toSignatureHtml = (value) => {
  const signature = String(value || '').trim();
  if (!signature) return '';
  return /<\/?[a-z][\s\S]*>/i.test(signature)
    ? signature
    : escapeHtml(signature).replace(/\r?\n/g, '<br>');
};

// Carnet d'adresses RétroMail : uniquement des adresses valides.
// Ajouter ici les nouvelles boîtes @association-rbe.fr à mesure qu'elles sont créées.
const PERMANENT_MAIL_CONTACTS = [
  { id: 'rbe-gaelle', name: 'Gaelle', email: 'g.champenois@association-rbe.fr' },
  { id: 'rbe-waiyl', name: 'Waiyl', email: 'w.belaidi@association-rbe.fr' },
  { id: 'gmail-rbe', name: 'GMAIL RBE', email: 'association.rbe@gmail.com' },
  { id: 'benjamin-van-steenwinckel', name: 'Benjamin VAN STEENWINCKEL', email: 'b.vansteen@cars-nedroma.com' }
];

const MAIL_PASSWORD_CHANGE_NOTICE_VERSION = '2026-07';

const normalizeDirectoryName = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]/gi, '')
  .toLowerCase();

const normalizeAvatarUrl = (value) => String(value || '')
  .replace(/^http:\/\/(attractive-kindness-rbe-serveurs\.up\.railway\.app)(?=\/|$)/i, 'https://$1');

const resolveMailIdentity = (email, reportedName, contactsByEmail) => {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const contact = contactsByEmail.get(normalizedEmail);
  const fallbackName = normalizedEmail
    .split('@')[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

  return {
    name: String(reportedName || '').trim() || contact?.name || fallbackName || normalizedEmail,
    avatar: normalizeAvatarUrl(contact?.avatar)
  };
};

const RBE_MAIL_DOMAIN = '@association-rbe.fr';

const normalizeMailContacts = (members, teamMembers = []) => {
  // Les adresses @association-rbe.fr ne sont plus déduites des matricules (boîtes non validées) :
  // seules celles du carnet ci-dessus sont proposées. Les fiches membres ne servent qu'aux photos.
  const avatarByEmail = new Map();
  for (const member of Array.isArray(members) ? members : []) {
    const email = buildRbeEmail(member.matricule);
    if (email && member.image) avatarByEmail.set(email, normalizeAvatarUrl(member.image));
  }
  for (const teamMember of Array.isArray(teamMembers) ? teamMembers : []) {
    const email = String(teamMember?.email || '').trim().toLowerCase();
    if (email && teamMember.image && !avatarByEmail.has(email)) avatarByEmail.set(email, normalizeAvatarUrl(teamMember.image));
  }

  const knownEmails = new Set(PERMANENT_MAIL_CONTACTS.map((contact) => contact.email));
  const contacts = PERMANENT_MAIL_CONTACTS.map((contact) => ({ ...contact, avatar: avatarByEmail.get(contact.email) || '' }));

  for (const teamMember of Array.isArray(teamMembers) ? teamMembers : []) {
    const email = String(teamMember?.email || '').trim().toLowerCase();
    if (!email || knownEmails.has(email) || email.endsWith(RBE_MAIL_DOMAIN)) continue;
    knownEmails.add(email);
    contacts.push({
      id: String(teamMember.id || email),
      name: String(teamMember.name || email).trim(),
      email,
      avatar: normalizeAvatarUrl(teamMember.image)
    });
  }

  return contacts.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
};

const attachmentsSignature = (attachments) => (attachments || [])
  .map((attachment) => `${attachment.filename}:${attachment.size}`)
  .join('|');

const draftContentSignature = (draft) => JSON.stringify([
  draft.to || '', draft.cc || '', draft.bcc || '', draft.subject || '', draft.body || '',
  attachmentsSignature(draft.attachments)
]);

const plainTextToHtml = (text) => escapeHtml(text).replace(/\r?\n/g, '<br>');

const htmlToPlainText = (html) => String(html || '')
  .replace(/<img[^>]*>/gi, '')
  .replace(/<\/(div|p|h[1-6]|li|tr|blockquote)>/gi, '\n')
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#0?39;/gi, "'").replace(/&amp;/gi, '&')
  .replace(/\n{3,}/g, '\n\n')
  .trim();
export default function Retromail() {
  const { user, matricule, member } = useUser();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { isOpen: isComposeOpen, onOpen: onComposeOpen, onClose: onComposeClose } = useDisclosure();
  const { isOpen: isSettingsOpen, onOpen: onSettingsOpen, onClose: onSettingsClose } = useDisclosure();
  const { isOpen: isPreviewOpen, onOpen: onPreviewOpen, onClose: onPreviewClose } = useDisclosure();
  const { isOpen: isTemplatesOpen, onOpen: onTemplatesOpen, onClose: onTemplatesClose } = useDisclosure();
  const { isOpen: isTemplatePreviewOpen, onOpen: onTemplatePreviewOpen, onClose: onTemplatePreviewClose } = useDisclosure();
  const { isOpen: isProfilePhotoCropOpen, onOpen: onProfilePhotoCropOpen, onClose: onProfilePhotoCropClose } = useDisclosure();
  const { isOpen: isTemplateEditorOpen, onOpen: onTemplateEditorOpen, onClose: onTemplateEditorClose } = useDisclosure();
  const { isOpen: isForgotPasswordOpen, onOpen: onForgotPasswordOpen, onClose: onForgotPasswordClose } = useDisclosure();
  const { isOpen: isPasswordChangeNoticeOpen, onOpen: onPasswordChangeNoticeOpen, onClose: onPasswordChangeNoticeClose } = useDisclosure();
  const { isOpen: isRetromailPasswordResetOpen, onOpen: onRetromailPasswordResetOpen, onClose: onRetromailPasswordResetClose } = useDisclosure();
  const { isOpen: isFoldersOpen, onOpen: onFoldersOpen, onClose: onFoldersClose } = useDisclosure();
  const foldersButtonRef = useRef(null);
  
  const cardBg = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const selectedBg = useColorModeValue('rbe.50', 'rbe.900');
  const readerActionBg = useColorModeValue('gray.50', 'gray.700');
  const mobileSurfaceBg = useColorModeValue('gray.50', 'gray.900');
  const isMobile = useBreakpointValue({ base: true, md: false }) || false;

  // États
  const [isConnected, setIsConnected] = useState(false);
  const [connectionLoading, setConnectionLoading] = useState(true);
  const [emails, setEmails] = useState([]);
  const [totalEmails, setTotalEmails] = useState(0);
  const [hasMoreEmails, setHasMoreEmails] = useState(false);
  const [loadingMoreEmails, setLoadingMoreEmails] = useState(false);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [readingEmail, setReadingEmail] = useState(false);
  const [readError, setReadError] = useState('');
  const [listError, setListError] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState(false);
  const listRequestRef = useRef(null);
  const listRetryOffsetRef = useRef(0);
  const listRevisionRef = useRef(0);
  const readRequestRef = useRef(null);
  const selectedEmailIdRef = useRef(null);
  const mailboxVersionRef = useRef(0);
  const mutationPendingRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mailFilter, setMailFilter] = useState('all');
  const [checkedEmailIds, setCheckedEmailIds] = useState([]);
  const [activeFolder, setActiveFolder] = useState("INBOX");
  const [showAutoConnectSuggest, setShowAutoConnectSuggest] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [drafts, setDrafts] = useState([]);
  const [draftsReady, setDraftsReady] = useState(false);
  const draftSaveFailedRef = useRef(false);
  const draftPersistenceRef = useRef(Promise.resolve());
  const draftSaveVersionRef = useRef(0);
  const [persistedDrafts, setPersistedDrafts] = useState([]);
  const [draftSaveError, setDraftSaveError] = useState(false);
  const composeBaselineRef = useRef('');
  const [currentDraftId, setCurrentDraftId] = useState(null);
  const lastSavedDraftPayloadRef = useRef('');
  const signatureEditorRef = useRef(null);
  const mailSettingsSaveTimerRef = useRef(null);
  const [mailContacts, setMailContacts] = useState([]);

  const mailContactsByEmail = useMemo(() => new Map(
    mailContacts.map((contact) => [String(contact.email || '').trim().toLowerCase(), contact])
  ), [mailContacts]);

  const selectedSenderIdentity = useMemo(
    () => resolveMailIdentity(selectedEmail?.from, selectedEmail?.fromName, mailContactsByEmail),
    [selectedEmail, mailContactsByEmail]
  );

  useEffect(() => {
    let isActive = true;

    Promise.all([
      membersAPI.getAll(),
      getAllTeamMembers(false).catch(() => [])
    ]).then(([{ members }, teamMembers]) => {
      if (isActive) setMailContacts(normalizeMailContacts(members, teamMembers));
    });

    return () => {
      isActive = false;
    };
  }, []);

  const folderOptions = useMemo(() => ([
    { key: 'INBOX', label: 'Boîte de réception', icon: FiInbox },
    { key: 'SENT', label: 'Envoyés', icon: FiSend },
    { key: 'DRAFTS', label: 'Brouillons', icon: FiEdit },
    { key: 'ARCHIVE', label: 'Archives', icon: FiArchive },
    { key: 'TRASH', label: 'Corbeille', icon: FiTrash2 },
    { key: 'SPAM', label: 'Spam', icon: FiTrash2 },
    { key: 'PROMOTIONS', label: 'Promotions', icon: FiTag },
    { key: 'SOCIAL_NETWORKS', label: 'Réseaux sociaux', icon: FiUsers }
  ]), []);

  const activeFolderLabel = useMemo(() => {
    return folderOptions.find((f) => f.key === activeFolder)?.label || activeFolder;
  }, [activeFolder, folderOptions]);

  const closeReader = useCallback(() => {
    readRequestRef.current?.abort();
    selectedEmailIdRef.current = null;
    setSelectedEmail(null);
    setReadingEmail(false);
    setReadError('');
  }, []);

  const resetMailboxView = useCallback(() => {
    mailboxVersionRef.current += 1;
    listRequestRef.current?.abort();
    closeReader();
    setEmails([]);
    setCheckedEmailIds([]);
    setTotalEmails(0);
    setHasMoreEmails(false);
    setLoadingMoreEmails(false);
    setListError('');
  }, [closeReader]);

  const changeFolder = useCallback((folderKey) => {
    onFoldersClose();
    if (folderKey === activeFolder) return;
    resetMailboxView();
    setLoading(folderKey !== 'DRAFTS');
    setActiveFolder(folderKey);
    setSearchQuery('');
    setMailFilter('all');
  }, [activeFolder, onFoldersClose, resetMailboxView]);

  const changeSearch = useCallback((value) => {
    resetMailboxView();
    setLoading(activeFolder !== 'DRAFTS');
    setSearchQuery(value);
  }, [activeFolder, resetMailboxView]);

  const changeFilter = (value) => {
    resetMailboxView();
    setLoading(true);
    setMailFilter(value);
  };

  useEffect(() => {
    if (!isMobile) onFoldersClose();
  }, [isMobile, onFoldersClose]);

  useEffect(() => () => {
    mailboxVersionRef.current += 1;
    listRequestRef.current?.abort();
    readRequestRef.current?.abort();
  }, []);

  // Formulaire de connexion Infomaniak
  const [emailAccount, setEmailAccount] = useState("");
  const [password, setPassword] = useState("");
  const [showMailPassword, setShowMailPassword] = useState(false);
  const [newMailPassword, setNewMailPassword] = useState("");
  const [newMailPasswordConfirmation, setNewMailPasswordConfirmation] = useState("");
  const [showNewMailPassword, setShowNewMailPassword] = useState(false);
  const [isCompletingMailPasswordReset, setIsCompletingMailPasswordReset] = useState(false);
  
  // Détecter et construire l'email automatiquement
  const deducedEmail = useMemo(() => {
    const typedLogin = String(emailAccount || '').trim().toLowerCase();

    // Si déjà un email complet dans le champ, utiliser tel quel
    if (typedLogin.includes('@')) return typedLogin;
    
    // Identifier l'identifiant de connexion (username)
    let username = '';
    
    // Priorité 1: saisie manuelle du login (ex: w.belaidi)
    if (typedLogin) {
      username = typedLogin;
    }
    // Priorité 2: matricule interne (ex: w.belaidi)
    else if ((member?.matricule || matricule) && !String(member?.matricule || matricule).includes('@')) {
      username = String(member?.matricule || matricule).trim().toLowerCase();
    }
    // Priorité 3: user.username (ex: w.belaidi)
    else if (user?.username && !user.username.includes('@')) {
      username = String(user.username).trim().toLowerCase();
    }
    // Priorité 4: Si user.email est un email externe, extraire la partie avant @
    else if (user?.email && user.email.includes('@')) {
      const userEmail = String(user.email).trim().toLowerCase();
      if (userEmail.endsWith('@association-rbe.fr')) {
        // Déjà le bon format
        return userEmail;
      } else {
        // Email externe : extraire la partie avant @
        username = userEmail.split('@')[0];
      }
    }
    
    if (!username) return '';
    
    // Construire l'email RBE : <identifiant>@association-rbe.fr
    return buildRbeEmail(username);
  }, [user, member, matricule, emailAccount]);

  const mailPasswordChangeNoticeKey = useMemo(() => {
    return `retromail:password-change-notice:${MAIL_PASSWORD_CHANGE_NOTICE_VERSION}:${deducedEmail}`;
  }, [deducedEmail]);

  const mailDisplayName = useMemo(() => formatRbeDisplayName(member, user), [member, user]);

  // Formulaire de composition
  const [composeTo, setComposeTo] = useState("");
  const [composeCc, setComposeCc] = useState("");
  const [composeBcc, setComposeBcc] = useState("");
  const [composeSubject, setComposeSubject] = useState("");
  const [composeBody, setComposeBody] = useState("");
  const [composeAttachments, setComposeAttachments] = useState([]);
  const aiConversationContext = useMemo(() => {
    const isReplyOrForward = /^(re|fwd)\s*:/i.test(composeSubject);
    if (!isReplyOrForward || !selectedEmail) return null;

    return {
      subject: selectedEmail.subject || composeSubject,
      from: selectedEmail.fromName || selectedEmail.from || '',
      to: selectedEmail.to || '',
      date: selectedEmail.date || '',
      body: String(selectedEmail.body || '').slice(0, 12000)
    };
  }, [composeSubject, selectedEmail]);

  const aiConversationMessages = useMemo(() => {
    if (!aiConversationContext) return [];

    const normalizeSubject = (subject) => String(subject || '')
      .replace(/^(re|fwd)\s*:\s*/gi, '')
      .trim()
      .toLocaleLowerCase('fr-FR');
    const threadSubject = normalizeSubject(aiConversationContext.subject);

    return emails
      .filter((email) => email.id !== selectedEmail?.id && normalizeSubject(email.subject) === threadSubject)
      .slice(0, 8)
      .map((email) => ({
        from: email.fromName || email.from || '',
        to: email.to || '',
        date: email.date || '',
        subject: email.subject || '',
        body: String(email.body || email.preview || '').slice(0, 2500)
      }));
  }, [aiConversationContext, emails, selectedEmail]);
  
  // Handlers mémorisés pour éviter les re-renders
  const handleComposeToChange = useCallback((e) => {
    setComposeTo(e.target.value);
  }, []);
  
  const handleComposeCcChange = useCallback((e) => {
    setComposeCc(e.target.value);
  }, []);
  
  const handleComposeBccChange = useCallback((e) => {
    setComposeBcc(e.target.value);
  }, []);
  
  const handleComposeSubjectChange = useCallback((e) => {
    setComposeSubject(e.target.value);
  }, []);
  
  const handleComposeBodyChange = useCallback((e) => {
    setComposeBody(e.target.value);
  }, []);
  
  // Prévisualisation de pièce jointe
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const attachmentRequestRef = useRef(null);
  useEffect(() => () => attachmentRequestRef.current?.abort(), []);
  const inlineImageRequestRef = useRef(null);
  const clearInlineImages = useCallback(() => {
    const request = inlineImageRequestRef.current;
    if (!request) return;
    request.controller.abort();
    request.urls.forEach(url => URL.revokeObjectURL(url));
    inlineImageRequestRef.current = null;
  }, []);
  useEffect(() => clearInlineImages, [clearInlineImages, selectedEmail?.id, selectedEmail?.html, activeFolder, readingEmail]);
  
  // Templates d'emails
  const [emailTemplates, setEmailTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplateFilter, setSelectedTemplateFilter] = useState('ALL');
  const [previewingTemplate, setPreviewingTemplate] = useState(null);
  
  // Paramètres mail
  const [profilePhoto, setProfilePhoto] = useState(() => localStorage.getItem('mail_profilePhoto') || '');
  const [signature, setSignature] = useState(() => localStorage.getItem('mail_signature') || '');
  const [mailFont, setMailFont] = useState(() => localStorage.getItem('mail_font') || 'Arial');
  const [mailSettingsLoaded, setMailSettingsLoaded] = useState(false);

  const signatureRef = useRef(signature);
  signatureRef.current = signature;

  const saveSignature = useCallback((nextSignature) => {
    setSignature(nextSignature);
    localStorage.setItem('mail_signature', nextSignature);
  }, []);

  useEffect(() => {
    const legacySignatureImage = localStorage.getItem('mail_signatureImage');
    if (!legacySignatureImage) return;

    setSignature((currentSignature) => {
      if (currentSignature.includes(legacySignatureImage)) return currentSignature;
      const migratedSignature = `${toSignatureHtml(currentSignature)}${currentSignature ? '<br>' : ''}<img src="${legacySignatureImage}" alt="Signature" style="max-width: 400px; height: auto;" />`;
      localStorage.setItem('mail_signature', migratedSignature);
      return migratedSignature;
    });
    localStorage.removeItem('mail_signatureImage');
  }, []);

  useEffect(() => {
    const editor = signatureEditorRef.current;
    const signatureHtml = toSignatureHtml(signature);
    if (editor && document.activeElement !== editor && editor.innerHTML !== signatureHtml) editor.innerHTML = signatureHtml;
  }, [signature]);

  // L'éditeur vit dans la fenêtre Paramètres (montée à l'ouverture) : on le remplit dès qu'il apparaît.
  const setSignatureEditorNode = useCallback((node) => {
    signatureEditorRef.current = node;
    if (node && !node.dataset.initialized) {
      node.innerHTML = toSignatureHtml(signatureRef.current);
      node.dataset.initialized = '1';
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    fetchWithCSRF(`${API}/api/mail/settings`, { method: 'GET' })
      .then(async (response) => {
        if (!response.ok) throw new Error('Paramètres indisponibles');
        return response.json();
      })
      .then(({ settings }) => {
        if (!isActive || !settings) return;
        const nextSignature = settings.signature || localStorage.getItem('mail_signature') || '';
        const nextProfilePhoto = settings.profilePhoto || localStorage.getItem('mail_profilePhoto') || '';
        const nextMailFont = settings.mailFont || localStorage.getItem('mail_font') || 'Arial';
        setSignature(nextSignature);
        setProfilePhoto(nextProfilePhoto);
        setMailFont(nextMailFont);
        localStorage.setItem('mail_signature', nextSignature);
        localStorage.setItem('mail_profilePhoto', nextProfilePhoto);
        localStorage.setItem('mail_font', nextMailFont);
      })
      .catch(() => {})
      .finally(() => {
        if (isActive) setMailSettingsLoaded(true);
      });

    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!mailSettingsLoaded) return undefined;

    clearTimeout(mailSettingsSaveTimerRef.current);
    mailSettingsSaveTimerRef.current = setTimeout(() => {
      fetchWithCSRF(`${API}/api/mail/settings`, {
        method: 'PUT',
        body: JSON.stringify({ signature, profilePhoto, mailFont })
      }).then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
      }).catch((error) => {
        console.warn('Sauvegarde distante des paramètres RétroMail impossible:', error);
        toast({
          title: 'Signature non enregistrée',
          description: 'La modification reste locale. Vérifiez votre connexion puis réessayez.',
          status: 'error',
          duration: 5000,
        });
      });
    }, 500);

    // La sauvegarde doit aussi se terminer après un changement de page.
    return undefined;
  }, [signature, profilePhoto, mailFont, mailSettingsLoaded, API, toast]);

  // Détecter si connecté avec NoReply
  const isNoReplyAccount = useMemo(() => {
    return emailAccount.toLowerCase().includes('noreply@association-rbe.fr');
  }, [emailAccount]);

  // Brouillons : chargés depuis IndexedDB, réécrits à chaque modification
  useEffect(() => {
    let isActive = true;
    loadDrafts().then((stored) => {
      if (!isActive) return;
      setPersistedDrafts(stored);
      setDrafts((current) => {
        const knownIds = new Set(current.map((draft) => draft.id));
        return [...current, ...stored.filter((draft) => !knownIds.has(draft.id))];
      });
    }).finally(() => {
      setDraftsReady(true);
    });
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(() => {
    if (!draftsReady) return;
    const version = ++draftSaveVersionRef.current;
    draftPersistenceRef.current = draftPersistenceRef.current.then(() => saveDrafts(drafts)).then(() => {
      if (version !== draftSaveVersionRef.current) return;
      setPersistedDrafts(drafts);
      setDraftSaveError(false);
      draftSaveFailedRef.current = false;
    }).catch((error) => {
      console.error('Erreur sauvegarde brouillons:', error);
      if (version !== draftSaveVersionRef.current) return;
      setDraftSaveError(true);
      if (draftSaveFailedRef.current) return;
      draftSaveFailedRef.current = true;
      toast({
        title: 'Brouillon non enregistré',
        description: 'Le stockage du navigateur est plein ou indisponible. Les pièces jointes ne sont pas conservées.',
        status: 'warning',
        duration: 6000
      });
    });
  }, [drafts, draftsReady, toast]);

  // Sauvegarder le brouillon actuel
  const saveDraft = useCallback((values = {}) => {
    const nextComposeTo = values.to ?? composeTo;
    const nextComposeCc = values.cc ?? composeCc;
    const nextComposeBcc = values.bcc ?? composeBcc;
    const nextComposeSubject = values.subject ?? composeSubject;
    const nextComposeBody = values.body ?? composeBody;
    const nextComposeAttachments = values.attachments ?? composeAttachments;

    const contentSignature = draftContentSignature({
      to: nextComposeTo, cc: nextComposeCc, bcc: nextComposeBcc, subject: nextComposeSubject,
      body: nextComposeBody, attachments: nextComposeAttachments
    });

    // Ne rien enregistrer tant que l'utilisateur n'a rien modifié (réponse / transfert vierges inclus)
    if (!currentDraftId && contentSignature === composeBaselineRef.current) return;
    if (!currentDraftId && !nextComposeTo.trim() && !nextComposeCc.trim() && !nextComposeBcc.trim() && !nextComposeSubject.trim() && !hasMailContent(nextComposeBody) && !/<img\s/i.test(nextComposeBody) && nextComposeAttachments.length === 0) {
      return;
    }

    if (lastSavedDraftPayloadRef.current === `${currentDraftId}|${contentSignature}`) return;

    const draftId = currentDraftId || `${Date.now()}`;
    lastSavedDraftPayloadRef.current = `${draftId}|${contentSignature}`;
    const draft = {
      id: draftId,
      to: nextComposeTo,
      cc: nextComposeCc,
      bcc: nextComposeBcc,
      subject: nextComposeSubject,
      body: nextComposeBody,
      attachments: nextComposeAttachments,
      savedAt: new Date().toISOString()
    };

    setDrafts((previous) => {
      const existingIndex = previous.findIndex((item) => item.id === draftId);
      if (existingIndex < 0) return [draft, ...previous];
      const next = [...previous];
      next[existingIndex] = draft;
      return next;
    });

    if (!currentDraftId) setCurrentDraftId(draftId);
  }, [composeTo, composeCc, composeBcc, composeSubject, composeBody, composeAttachments, currentDraftId]);

  const handleComposeClose = useCallback((body) => {
    saveDraft(typeof body === 'string' ? { body } : {});
    onComposeClose();
  }, [onComposeClose, saveDraft]);

  // Enregistrement automatique après une courte pause de saisie
  useEffect(() => {
    if (!isComposeOpen) return undefined;

    const timer = setTimeout(() => saveDraft(), 800);
    return () => clearTimeout(timer);
  }, [composeTo, composeCc, composeBcc, composeSubject, composeBody, composeAttachments, isComposeOpen, saveDraft]);

  // Démarrer une nouvelle composition en repartant d'un état propre
  const beginCompose = useCallback((values = {}) => {
    const next = {
      to: values.to || '',
      cc: values.cc || '',
      bcc: values.bcc || '',
      subject: values.subject || '',
      body: values.body || '',
      attachments: values.attachments || []
    };
    composeBaselineRef.current = draftContentSignature(next);
    lastSavedDraftPayloadRef.current = '';
    setCurrentDraftId(null);
    setComposeTo(next.to);
    setComposeCc(next.cc);
    setComposeBcc(next.bcc);
    setComposeSubject(next.subject);
    setComposeBody(next.body);
    setComposeAttachments(next.attachments);
    onComposeOpen();
  }, [onComposeOpen]);

  // Charger un brouillon
  const loadDraft = useCallback((draft) => {
    composeBaselineRef.current = draftContentSignature(draft);
    lastSavedDraftPayloadRef.current = '';
    setComposeTo(draft.to || '');
    setComposeCc(draft.cc || '');
    setComposeBcc(draft.bcc || '');
    setComposeSubject(draft.subject || '');
    setComposeBody(draft.body || '');
    setComposeAttachments(draft.attachments || []);
    setCurrentDraftId(draft.id);

    onComposeOpen();
  }, [onComposeOpen]);

  // Supprimer un brouillon
  const deleteDraft = useCallback((draftId, { silent = false } = {}) => {
    setDrafts((previous) => previous.filter((draft) => draft.id !== draftId));

    if (currentDraftId === draftId) {
      setCurrentDraftId(null);
    }

    if (!silent) {
      toast({
        title: "Brouillon supprimé",
        status: "success",
        duration: 2000
      });
    }
  }, [currentDraftId, toast]);

  const discardCompose = () => {
    if (!window.confirm('Supprimer ce brouillon et ses pièces jointes de cet appareil ?')) return;
    if (currentDraftId) deleteDraft(currentDraftId);
    onComposeClose();
  };

  const composeSignature = draftContentSignature({
    to: composeTo, cc: composeCc, bcc: composeBcc, subject: composeSubject, body: composeBody, attachments: composeAttachments
  });
  const persistedDraft = persistedDrafts.find((draft) => draft.id === currentDraftId);
  const draftStatus = draftSaveError ? 'error'
    : persistedDraft && draftContentSignature(persistedDraft) === composeSignature ? 'saved'
      : !currentDraftId && composeSignature === composeBaselineRef.current ? 'idle' : 'saving';
  // Auto-remplir l'email au montage
  useEffect(() => {
    if (deducedEmail && !emailAccount) {
      setEmailAccount(deducedEmail);
    }
  }, [deducedEmail]);

  const fetchAttachmentBlob = useCallback(async (attachment, signal) => {
    if (attachment.content) {
      const binaryString = atob(attachment.content);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return new Blob([bytes], { type: attachment.contentType });
    }
    if (!attachment.messageId || !attachment.part) throw new Error('Référence de pièce jointe absente. Rouvrez le message.');
    const response = await fetchWithCSRF(`${API}/api/mail/attachment/${encodeURIComponent(attachment.messageId)}/${encodeURIComponent(attachment.part)}?folder=${encodeURIComponent(attachment.folder || 'INBOX')}`, { signal });
    if (!response.ok) {
      const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
      throw new Error(data?.error || `Téléchargement impossible (HTTP ${response.status}).`);
    }
    const blob = await response.blob();
    return new Blob([blob], { type: attachment.contentType || blob.type });
  }, []);

  const loadInlineImages = async (document) => {
    clearInlineImages();
    const controller = new AbortController();
    const request = { controller, urls: [] };
    inlineImageRequestRef.current = request;
    const targets = new Map();
    const images = (selectedEmail.attachments || []).filter(attachment =>
      attachment.cid && attachment.contentType?.startsWith('image/')
    );
    document.querySelectorAll('[src], [background]').forEach(element => {
      for (const attribute of ['src', 'background']) {
        const source = element.getAttribute(attribute)?.trim();
        if (!/^cid:/i.test(source || '')) continue;
        const cid = source.slice(4).replace(/^<|>$/g, '');
        const attachment = images.find(image => image.cid === cid || encodeURIComponent(image.cid) === cid);
        if (!attachment) {
          console.warn('Image intégrée introuvable dans les pièces jointes:', cid);
          continue;
        }
        if (!targets.has(attachment)) targets.set(attachment, []);
        targets.get(attachment).push({ element, attribute });
      }
    });
    let failed = false;
    // Load sequentially to avoid opening an IMAP connection for every image at once.
    for (const [attachment, elements] of targets) {
      if (controller.signal.aborted) return;
      try {
        const blob = await fetchAttachmentBlob(attachment, controller.signal);
        if (controller.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        request.urls.push(url);
        elements.forEach(({ element, attribute }) => {
          if (attribute === 'src') element.removeAttribute('srcset');
          element.setAttribute(attribute, url);
        });
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Chargement image intégrée impossible:', error);
        failed = true;
      }
    }
    if (failed) {
      toast({ title: 'Certaines images n’ont pas pu être chargées', description: 'Rouvrez le message pour réessayer. Les pièces jointes restent disponibles.', status: 'warning' });
    }
  };

  const loadAttachmentContent = useCallback(async (attachment, signal) => {
    if (attachment.content) return attachment;
    const blob = await fetchAttachmentBlob(attachment, signal);
    const content = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('Impossible de lire la pièce jointe téléchargée.'));
      reader.readAsDataURL(blob);
    });
    return { ...attachment, content, size: blob.size };
  }, [fetchAttachmentBlob]);

  const handleDownloadAttachment = async attachment => {
    if (attachmentRequestRef.current) return;
    const controller = new AbortController();
    attachmentRequestRef.current = controller;
    setAttachmentBusy(true);
    try {
      const blob = await fetchAttachmentBlob(attachment, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.filename || 'piece-jointe';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (!controller.signal.aborted) toast({ title: 'Téléchargement impossible', description: error.message, status: 'error' });
    } finally {
      attachmentRequestRef.current = null;
      if (!controller.signal.aborted) setAttachmentBusy(false);
    }
  };

  const handleDownloadAttachmentsZip = async () => {
    if (!selectedEmail || attachmentRequestRef.current) return;
    const messageId = selectedEmail.id;
    const folder = activeFolder;
    const controller = new AbortController();
    attachmentRequestRef.current = controller;
    setAttachmentBusy(true);
    try {
      const response = await fetchWithCSRF(`${API}/api/mail/attachments/${encodeURIComponent(messageId)}/zip?folder=${encodeURIComponent(folder)}`, { signal: controller.signal });
      if (!response.ok) {
        const data = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
        throw new Error(data?.error || `Téléchargement ZIP impossible (HTTP ${response.status}).`);
      }
      if (!response.headers.get('content-type')?.includes('application/zip')) {
        throw new Error('Le serveur n’a pas renvoyé une archive ZIP.');
      }
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `retromail-${messageId}-pieces-jointes.zip`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (!controller.signal.aborted) toast({ title: 'ZIP non téléchargé', description: error.message, status: 'error' });
    } finally {
      attachmentRequestRef.current = null;
      if (!controller.signal.aborted) setAttachmentBusy(false);
    }
  };

  // Vérifier la connexion au montage
  useEffect(() => {
    checkConnection();
  }, []);
  
  // Suggérer la connexion auto si l'utilisateur a un email valide
  useEffect(() => {
    if (!isConnected && !connectionLoading && deducedEmail && deducedEmail.includes('@')) {
      // Afficher la suggestion après 1 seconde
      const timer = setTimeout(() => {
        setShowAutoConnectSuggest(true);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [isConnected, connectionLoading, deducedEmail]);

  const checkConnection = async () => {
    setConnectionLoading(true);
    try {
      const res = await fetchWithCSRF(`${API}/api/mail/status`, {
        method: 'GET'
      });
      
      if (res.ok) {
        const data = await res.json();
        setIsConnected(data.connected);
        if (data.connected && data.email) {
          setEmailAccount(data.email);
          if (data.mustChangeRetromailPassword) {
            setIsConnected(false);
            onRetromailPasswordResetOpen();
            return;
          }
          // Sauvegarder l'état connecté dans sessionStorage
          sessionStorage.setItem('mail_connected', 'true');
          sessionStorage.setItem('mail_account', data.email);
        } else {
          // Nettoyer si pas connecté
          sessionStorage.removeItem('mail_connected');
          sessionStorage.removeItem('mail_account');
        }
      }
    } catch (e) {
      console.warn("Vérification connexion mail échouée:", e);
      sessionStorage.removeItem('mail_connected');
      sessionStorage.removeItem('mail_account');
    } finally {
      setConnectionLoading(false);
    }
  };

  // Charger les emails
  const loadEmails = useCallback(async (offset = 0) => {
    if (!isConnected) return;
    listRequestRef.current?.abort();
    setListError('');
    
    // DRAFTS est géré localement, pas besoin de charger depuis l'API
    if (activeFolder === 'DRAFTS') {
      setEmails([]);
      setTotalEmails(0);
      setHasMoreEmails(false);
      setLoading(false);
      setLoadingMoreEmails(false);
      return;
    }

    const controller = new AbortController();
    listRequestRef.current = controller;
    const query = searchQuery.trim();
    if (offset === 0) setLoading(true);
    setLoadingMoreEmails(offset > 0);
    try {
      const res = await fetchWithCSRF(`${API}/api/mail/list?folder=${encodeURIComponent(activeFolder)}&limit=50&offset=${offset}&filter=${mailFilter}${query ? `&q=${encodeURIComponent(query)}` : ''}`, {
        method: 'GET',
        signal: controller.signal
      });
      
      if (res.ok) {
        const data = await res.json();
        if (controller.signal.aborted) return;
        listRevisionRef.current += 1;
        const nextEmails = data.emails || [];
        if (offset === 0) setCheckedEmailIds(previous => previous.filter(id => nextEmails.some(email => email.id === id)));
        setEmails((currentEmails) => offset === 0
          ? nextEmails
          : [...currentEmails, ...nextEmails.filter((email) => !currentEmails.some((currentEmail) => currentEmail.id === email.id))]
        );
        setTotalEmails(Number.isFinite(data.total) ? data.total : nextEmails.length);
        setHasMoreEmails(Boolean(data.hasMore));
      } else {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || "Impossible de charger les emails");
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      console.error("Erreur chargement emails:", e);
      listRetryOffsetRef.current = offset;
      setListError(e.message || "Erreur de connexion");
      toast({
        title: "Erreur",
        description: e.message || "Erreur de connexion",
        status: "error",
        duration: 3000
      });
    } finally {
      if (!controller.signal.aborted) {
        listRequestRef.current = null;
        setLoading(false);
        setLoadingMoreEmails(false);
      }
    }
  }, [isConnected, activeFolder, searchQuery, mailFilter, toast]);

  useEffect(() => {
    if (!isConnected) return undefined;
    const timer = setTimeout(() => loadEmails(), searchQuery ? 400 : 0);
    return () => {
      clearTimeout(timer);
      listRequestRef.current?.abort();
    };
  }, [isConnected, searchQuery, loadEmails]);

  // Connexion à Infomaniak
  const handleConnect = async () => {
    const normalizeMailLogin = (rawEmail) => {
      const normalized = String(rawEmail || '').trim().toLowerCase();

      // Corrige faute de frappe frequente observee en production
      if (normalized.endsWith('@ssociation-rbe.fr')) {
        return normalized.replace('@ssociation-rbe.fr', '@association-rbe.fr');
      }

      return normalized;
    };

    const finalEmail = normalizeMailLogin(emailAccount.includes('@') ? emailAccount : deducedEmail);
    
    console.log('🔐 Tentative de connexion:', { 
      emailAccount, 
      deducedEmail, 
      finalEmail,
      hasPassword: !!password 
    });
    
    if (!finalEmail.trim()) {
      toast({
        title: "Email requis",
        description: "Veuillez saisir votre identifiant email",
        status: "warning",
        duration: 3000
      });
      return;
    }
    
    if (!password.trim()) {
      toast({
        title: "Mot de passe requis",
        description: "Veuillez saisir votre mot de passe",
        status: "warning",
        duration: 3000
      });
      return;
    }
    
    setShowAutoConnectSuggest(false);

    setLoading(true);
    try {
      const res = await fetchWithCSRF(`${API}/api/mail/connect`, {
        method: 'POST',
        body: JSON.stringify({
          email: finalEmail,
          password: password
        })
      });

      if (res.ok) {
        const data = await res.json();
        setEmailAccount(finalEmail); // Mémoriser l'email utilisé
        if (data.mustChangeRetromailPassword) {
          setPassword("");
          onRetromailPasswordResetOpen();
          return;
        }
        setIsConnected(true);
        // Sauvegarder dans sessionStorage pour persistance
        sessionStorage.setItem('mail_connected', 'true');
        sessionStorage.setItem('mail_account', finalEmail);
        // Note: on garde le mot de passe pour permettre l'autocomplete navigateur
        toast({
          title: "Connecté ! 📧",
          description: `Connecté à ${finalEmail}`,
          status: "success",
          duration: 3000
        });
        if (!localStorage.getItem(`retromail:password-change-notice:${MAIL_PASSWORD_CHANGE_NOTICE_VERSION}:${finalEmail}`)) {
          onPasswordChangeNoticeOpen();
        }
        // Charger les emails
        await loadEmails();
      } else {
        const data = await res.json();
        const errorMessage = data.error || "Échec de connexion";
        throw new Error(errorMessage === "Non authentifié" 
          ? "Email ou mot de passe incorrect. Vérifiez vos identifiants." 
          : errorMessage);
      }
    } catch (e) {
      console.error("Erreur connexion:", e);
      toast({
        title: "Erreur de connexion",
        description: e.message,
        status: "error",
        duration: 4000
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteMailPasswordReset = async () => {
    if (newMailPassword.length < 12) {
      toast({ title: 'Mot de passe insuffisant', description: 'Utilisez au moins 12 caractères.', status: 'warning', duration: 3000 });
      return;
    }
    if (newMailPassword !== newMailPasswordConfirmation) {
      toast({ title: 'Mots de passe différents', description: 'Les deux saisies doivent être identiques.', status: 'warning', duration: 3000 });
      return;
    }

    try {
      setIsCompletingMailPasswordReset(true);
      const response = await fetchWithCSRF(`${API}/api/mail/password-reset/complete`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: newMailPassword, confirmPassword: newMailPasswordConfirmation })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Modification du mot de passe impossible.');

      setNewMailPassword("");
      setNewMailPasswordConfirmation("");
      onRetromailPasswordResetClose();
      sessionStorage.removeItem('mail_connected');
      sessionStorage.removeItem('mail_account');
      toast({ title: 'Mot de passe mis à jour', description: 'Reconnectez-vous à RétroMail avec votre nouveau mot de passe.', status: 'success', duration: 5000 });
    } catch (error) {
      toast({ title: 'Modification impossible', description: error.message, status: 'error', duration: 5000 });
    } finally {
      setIsCompletingMailPasswordReset(false);
    }
  };

  // Déconnexion
  const handleDisconnect = async () => {
    try {
      await fetchWithCSRF(`${API}/api/mail/disconnect`, {
        method: 'POST'
      });
      
      setIsConnected(false);
      resetMailboxView();
      setEmailAccount("");
      
      // Nettoyer sessionStorage
      sessionStorage.removeItem('mail_connected');
      sessionStorage.removeItem('mail_account');
      
      toast({
        title: "Déconnecté",
        description: "Votre compte mail a été déconnecté",
        status: "info",
        duration: 2000
      });
    } catch (e) {
      console.error("Erreur déconnexion:", e);
    }
  };

  // Minifier le HTML pour éviter le clipping Gmail (contenu abrégé)
  const minifyHtml = useCallback((html) => {
    if (!html) return html;
    
    // Si petit (< 50KB), pas besoin de minifier
    if (html.length < 50 * 1024) {
      console.log(`📦 HTML petit (${(html.length / 1024).toFixed(1)}KB) - Pas de minification`);
      return html;
    }
    
    // Gmail clippe les emails > 102KB, on doit donc optimiser
    const minified = html
      // Supprimer les commentaires HTML
      .replace(/<!--[\s\S]*?-->/g, '')
      // Supprimer les espaces multiples (en une seule passe)
      .replace(/\s\s+/g, ' ')
      // Supprimer les espaces avant/après les balises
      .replace(/>\s+</g, '><')
      .trim();
    
    const originalSize = (html.length / 1024).toFixed(1);
    const minifiedSize = (minified.length / 1024).toFixed(1);
    const savings = ((1 - minified.length / html.length) * 100).toFixed(0);
    
    console.log(`📦 HTML minifié: ${originalSize}KB → ${minifiedSize}KB (${savings}% réduit)`);
    
    // Si toujours > 102KB après minification, avertir
    if (minified.length > 102 * 1024) {
      console.warn(`⚠️ Email volumineux (${minifiedSize}KB) - Risque de clipping Gmail`);
    }
    
    return minified;
  }, []);

  // Compresser une image si nécessaire
  const compressImage = useCallback(async (file) => {
    return new Promise((resolve) => {
      let settled = false;
      const useOriginalFile = (reason) => {
        if (settled) return;
        settled = true;
        console.warn(`Compression ignorée pour ${file.name}: ${reason}`);
        resolve(file);
      };

      // Ne compresser que si > 500 KB
      if (file.size <= 500 * 1024 || !file.type.startsWith('image/')) {
        useOriginalFile('fichier non éligible');
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new window.Image();
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            let width = img.width;
            let height = img.height;
            
            // Réduire si trop grande (max 1920px)
            const maxDimension = 1920;
            if (width > maxDimension || height > maxDimension) {
              if (width > height) {
                height = (height / width) * maxDimension;
                width = maxDimension;
              } else {
                width = (width / height) * maxDimension;
                height = maxDimension;
              }
            }

            const ctx = canvas.getContext('2d');
            if (!ctx || !width || !height) {
              useOriginalFile('dimensions ou contexte canvas indisponibles');
              return;
            }

            canvas.width = width;
            canvas.height = height;
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);

            // Compresser en JPEG qualité 0.8
            canvas.toBlob(
              (blob) => {
                if (!blob) {
                  useOriginalFile('conversion canvas impossible');
                  return;
                }
                if (settled) return;
                settled = true;
                const compressedFile = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', {
                  type: 'image/jpeg',
                  lastModified: Date.now()
                });
                console.log(`🗜️ Image compressée: ${(file.size/1024).toFixed(0)}KB → ${(compressedFile.size/1024).toFixed(0)}KB`);
                resolve(compressedFile);
              },
              'image/jpeg',
              0.8
            );
          } catch (error) {
            useOriginalFile(error.message || 'erreur de compression');
          }
        };
        img.onerror = () => useOriginalFile('format image non décodable par le navigateur');
        img.src = e.target?.result;
      };
      reader.onerror = () => useOriginalFile('lecture du fichier impossible');
      reader.onabort = () => useOriginalFile('lecture du fichier annulée');
      reader.readAsDataURL(file);
    });
  }, []);

  // Gérer l'upload de pièces jointes
  const handleFileUpload = useCallback(async (e) => {
    const files = Array.from(e.target.files || []);
    if (e.target && 'value' in e.target) e.target.value = ''; // permet de re-sélectionner le même fichier
    if (files.length === 0) return;

    // Limiter la taille totale des pièces jointes (anciennes + nouvelles) à 20 MB
    const maxSize = 20 * 1024 * 1024;
    const totalSize = files.reduce((sum, f) => sum + f.size, 0);
    const alreadyAttached = composeAttachments.reduce((sum, a) => sum + (a.size || 0), 0);
    
    if (totalSize + alreadyAttached > maxSize) {
      toast({
        title: "Fichiers trop volumineux",
        description: "La taille totale des pièces jointes ne doit pas dépasser 20 MB",
        status: "warning",
        duration: 4000
      });
      return;
    }

    // Afficher un toast pour les gros fichiers
    if (totalSize > 2 * 1024 * 1024) {
      toast({
        title: "⏳ Traitement en cours...",
        description: `Compression des images (${(totalSize/1024/1024).toFixed(1)} MB)`,
        status: "info",
        duration: 2000
      });
    }

    try {
      // Compresser les images d'abord
      const processedFiles = await Promise.all(
        files.map(file => compressImage(file))
      );

      const attachmentsData = await Promise.all(
        processedFiles.map(file => {
          return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              // Extraire le base64 pur (sans le préfixe data:xxx;base64,)
              const dataUrl = reader.result;
              const base64Match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
              
              if (!base64Match) {
                reject(new Error('Format base64 invalide'));
                return;
              }
              
              // Nettoyer le base64 : supprimer tous les espaces/retours à la ligne
              const base64Clean = base64Match[1].replace(/\s+/g, '');
              
              // Valider que c'est bien du base64
              if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64Clean)) {
                reject(new Error('Base64 contient des caractères invalides'));
                return;
              }
              
              resolve({
                filename: file.name,
                contentType: file.type || 'application/octet-stream',
                size: file.size,
                content: base64Clean
              });
            };
            reader.onerror = (error) => {
              console.error('Erreur lecture fichier:', error);
              reject(error);
            };
            reader.readAsDataURL(file);
          });
        })
      );

      setComposeAttachments(prev => [...prev, ...attachmentsData]);
      
      const newTotalSize = attachmentsData.reduce((sum, a) => sum + a.size, 0);
      toast({
        title: "Fichiers ajoutés",
        description: `${files.length} fichier(s) - ${(newTotalSize/1024).toFixed(0)} KB`,
        status: "success",
        duration: 2000
      });
    } catch (err) {
      console.error("Erreur upload:", err);
      toast({
        title: "Erreur",
        description: "Impossible de lire les fichiers",
        status: "error",
        duration: 3000
      });
    }
  }, [toast, compressImage, composeAttachments]);

  // Retirer une pièce jointe
  const handleRemoveAttachment = useCallback((index) => {
    setComposeAttachments(prev => prev.filter((_, i) => i !== index));
  }, []);

  // Prévisualiser une pièce jointe
  const handlePreviewAttachment = async (attachment) => {
    if (attachmentRequestRef.current) return;
    const controller = new AbortController();
    attachmentRequestRef.current = controller;
    setAttachmentBusy(true);
    try {
      const loaded = await loadAttachmentContent(attachment, controller.signal);
      if (controller.signal.aborted) return;
      setPreviewAttachment(loaded);
      onPreviewOpen();
    } catch (error) {
      if (!controller.signal.aborted) toast({ title: 'Aperçu impossible', description: error.message, status: 'error' });
    } finally {
      attachmentRequestRef.current = null;
      if (!controller.signal.aborted) setAttachmentBusy(false);
    }
  };

  // Transférer une pièce jointe (l'ajouter au formulaire de composition)
  const handleForwardAttachment = async (attachment) => {
    if (attachmentRequestRef.current) return;
    const controller = new AbortController();
    attachmentRequestRef.current = controller;
    setAttachmentBusy(true);
    try {
      const loaded = await loadAttachmentContent(attachment, controller.signal);
      if (controller.signal.aborted) return;
      setComposeAttachments(prev => [...prev, loaded]);
      toast({ title: 'Pièce jointe ajoutée', description: `${attachment.filename} ajouté à la composition`, status: 'success' });
      onComposeOpen();
    } catch (error) {
      if (!controller.signal.aborted) toast({ title: 'Transfert impossible', description: error.message, status: 'error' });
    } finally {
      attachmentRequestRef.current = null;
      if (!controller.signal.aborted) setAttachmentBusy(false);
    }
  };

  // Déterminer si un fichier est prévisualisable
  const isPreviewable = (contentType) => {
    if (!contentType) return false;
    return (
      contentType.startsWith('image/') ||
      contentType === 'application/pdf' ||
      contentType.startsWith('text/') ||
      contentType === 'application/json'
    );
  };

  // Charger les templates d'emails depuis l'API
  const loadEmailTemplates = useCallback(async () => {
    if (!isNoReplyAccount) return;
    
    setTemplatesLoading(true);
    try {
      const res = await fetchWithCSRF(`${API}/api/email-templates`, {
        method: 'GET'
      });

      if (res.ok) {
        const data = await res.json();
        setEmailTemplates(data.templates || []);
        console.log(`📧 ${data.templates?.length || 0} templates chargés`);
      } else {
        throw new Error('Erreur lors du chargement des templates');
      }
    } catch (error) {
      console.error('Erreur chargement templates:', error);
      toast({
        title: "Erreur",
        description: "Impossible de charger les templates",
        status: "error",
        duration: 3000
      });
    } finally {
      setTemplatesLoading(false);
    }
  }, [isNoReplyAccount, toast]);

  // Appliquer un template au formulaire de composition
  const applyTemplate = (template) => {
    beginCompose({ subject: template.subject || '', body: template.body || '' });
    
    toast({
      title: "Template chargé",
      description: `Template "${template.name}" appliqué. Vous pouvez maintenant le modifier.`,
      status: "success",
      duration: 3000
    });
    
    onTemplatesClose();
  };

  // Prévisualiser un template avant de l'appliquer
  const previewTemplate = useCallback((template, e) => {
    e?.stopPropagation();
    setPreviewingTemplate(template);
    onTemplatePreviewOpen();
  }, [onTemplatePreviewOpen]);

  // Charger les templates quand on se connecte avec NoReply
  useEffect(() => {
    if (isConnected && isNoReplyAccount) {
      loadEmailTemplates();
    }
  }, [isConnected, isNoReplyAccount, loadEmailTemplates]);

  // Envoyer un email
  const handleSendEmail = useCallback(async (bodyOverride) => {
    const toRecipients = parseMailRecipients(composeTo);
    const ccRecipients = parseMailRecipients(composeCc);
    const bccRecipients = parseMailRecipients(composeBcc);
    const messageBody = bodyOverride ?? composeBody;
    const hasContent = composeSubject.trim() || hasMailContent(messageBody) || /<img\s/i.test(messageBody) || composeAttachments.length > 0;

    if (toRecipients.length === 0 || !hasContent) {
      toast({
        title: "Champs requis",
        description: "Ajoutez un destinataire et un objet, un message ou une pièce jointe",
        status: "warning",
        duration: 3000
      });
      return;
    }

    // Calculer la taille totale des pièces jointes
    const totalAttachmentSize = composeAttachments.reduce((sum, a) => sum + a.size, 0);
    const isLargeAttachment = totalAttachmentSize > 2 * 1024 * 1024;

    if (isLargeAttachment) {
      toast({
        title: "📤 Envoi en cours...",
        description: `Transmission de ${(totalAttachmentSize/1024/1024).toFixed(1)} MB, patientez...`,
        status: "info",
        duration: 5000,
        isClosable: true
      });
    }

    setIsSending(true);
    try {
      const emailFont = `${mailFont || 'Arial'}, Arial, sans-serif`;
      const isFullHtml = /^\s*<!DOCTYPE|^\s*<html|<\/html>/i.test(messageBody);
      const hasHtmlTags = /<(div|p|table|h[1-6]|ul|ol|li|span|strong|b|em|i|u|a|img|blockquote|br)[\s>/]/i.test(messageBody);
      let finalHtml;
      let textBody;

      if (isFullHtml) {
        // Template complet : envoyé tel quel (avec un identifiant unique contre le regroupement Gmail)
        const uniqueId = Date.now() + Math.random().toString(36).substring(2, 9);
        finalHtml = messageBody.replace('</body>', `<span style="display:none;">${uniqueId}</span></body>`);
        textBody = htmlToPlainText(messageBody);
      } else {
        const contentHtml = hasHtmlTags ? messageBody : plainTextToHtml(messageBody);
        const signatureHtmlVersion = toSignatureHtml(signature);
        const signatureAlreadyInserted = /data-rbe-signature/.test(contentHtml);
        const identityBlock = signatureHtmlVersion && !signatureAlreadyInserted
          ? `<div data-rbe-signature="1" style="margin-top:16px;">${signatureHtmlVersion}</div>`
          : '';

        finalHtml = minifyHtml(`<div style="font-family:${emailFont};font-size:14px;line-height:1.6;color:#333;">${contentHtml}${identityBlock}</div>`);
        textBody = htmlToPlainText(`${contentHtml}${identityBlock ? `<br>${identityBlock}` : ''}`);
      }

      const res = await fetchWithCSRF(`${API}/api/mail/send`, {
        method: 'POST',
        body: JSON.stringify({
          to: toRecipients,
          cc: ccRecipients.length > 0 ? ccRecipients : undefined,
          bcc: bccRecipients.length > 0 ? bccRecipients : undefined,
          subject: composeSubject,
          body: textBody,
          html: finalHtml,
          fromName: mailDisplayName,
          attachments: composeAttachments
        })
      });
      if (res.ok) {
        const result = await res.json().catch(() => ({}));
        if (Number.isFinite(Number(result.attachmentCount)) && Number(result.attachmentCount) !== composeAttachments.length) {
          console.warn('Le compteur de pièces jointes retourné par le serveur diffère de la demande.', {
            expected: composeAttachments.length,
            received: result.attachmentCount,
            messageId: result.messageId
          });
        }
        const recipients = [...toRecipients, ...ccRecipients, ...bccRecipients].join(', ');
        const attachmentDescription = composeAttachments.length > 0
          ? ` avec ${composeAttachments.length} piece(s) jointe(s)`
          : '';
        toast({
          title: "Email envoyé ! 📨",
          description: `Message envoyé à ${recipients}${attachmentDescription}`,
          status: "success",
          duration: 3000
        });
        
        // Le message est parti : le brouillon correspondant n'a plus lieu d'être
        if (currentDraftId) deleteDraft(currentDraftId, { silent: true });
        composeBaselineRef.current = '';
        lastSavedDraftPayloadRef.current = '';
        setCurrentDraftId(null);
        setComposeTo('');
        setComposeCc('');
        setComposeBcc('');
        setComposeSubject('');
        setComposeBody('');
        setComposeAttachments([]);
        onComposeClose();
      } else {
        const responseText = await res.text();
        let errorMessage = `Le serveur a refusé l'envoi (HTTP ${res.status}).`;

        try {
          const data = JSON.parse(responseText);
          errorMessage = data.error || errorMessage;
        } catch {
          if (responseText) errorMessage = `${errorMessage} ${responseText.slice(0, 180)}`;
        }

        throw new Error(errorMessage);
      }
    } catch (e) {
      console.error("Erreur envoi:", e);
      toast({
        title: "Erreur d'envoi",
        description: e.message,
        status: "error",
        duration: 4000
      });
    } finally {
      setIsSending(false);
    }
  }, [composeTo, composeCc, composeBcc, composeSubject, composeBody, composeAttachments, currentDraftId, deleteDraft, signature, mailDisplayName, mailFont, toast, onComposeClose, minifyHtml]);

  const removeEmailFromView = (emailId, listRevision) => {
    if (selectedEmailIdRef.current === emailId) closeReader();
    // Une actualisation concurrente peut déjà avoir comptabilisé la suppression.
    if (listRevision !== listRevisionRef.current || !emails.some(email => email.id === emailId)) {
      loadEmails();
      return;
    }
    // Une liste chargée avant la mutation ne doit pas réintroduire le message.
    listRequestRef.current?.abort();
    setLoading(false);
    setLoadingMoreEmails(false);
    setEmails(previous => previous.filter(email => email.id !== emailId));
    setCheckedEmailIds(previous => previous.filter(id => id !== emailId));
    setTotalEmails(previous => Math.max(0, previous - 1));
  };

  // Supprimer un email
  const handleDeleteEmail = async (emailId, folder = activeFolder) => {
    if (mutationPendingRef.current) return;
    if (['TRASH', 'SPAM'].includes(folder) && !window.confirm("Supprimer définitivement cet email ?")) return;
    const version = mailboxVersionRef.current;
    const listRevision = listRevisionRef.current;
    mutationPendingRef.current = true;
    setUpdatingEmail(true);

    try {
      const res = await fetchWithCSRF(`${API}/api/mail/delete/${emailId}?folder=${encodeURIComponent(folder)}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        const result = await res.json().catch(() => ({}));
        if (version === mailboxVersionRef.current) removeEmailFromView(emailId, listRevision);
        toast({
          title: result.permanent ? "Email supprimé définitivement" : "Email déplacé dans la corbeille",
          status: "success",
          duration: 2000
        });
      } else {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Impossible de supprimer l'email");
      }
    } catch (e) {
      console.error("Erreur suppression:", e);
      toast({
        title: "Erreur",
        description: e.message || "Impossible de supprimer l'email",
        status: "error",
        duration: 3000
      });
    } finally {
      mutationPendingRef.current = false;
      setUpdatingEmail(false);
    }
  };

  const handleMoveEmail = async (emailId, toFolder, label) => {
    if (mutationPendingRef.current || toFolder === activeFolder) return;
    const version = mailboxVersionRef.current;
    const listRevision = listRevisionRef.current;
    mutationPendingRef.current = true;
    setUpdatingEmail(true);
    try {
      const res = await fetchWithCSRF(`${API}/api/mail/move/${emailId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromFolder: activeFolder, toFolder })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Impossible de déplacer l'email");
      if (version === mailboxVersionRef.current) removeEmailFromView(emailId, listRevision);
      toast({ title: label, status: "success", duration: 2000 });
    } catch (e) {
      toast({ title: "Erreur", description: e.message, status: "error", duration: 3000 });
    } finally {
      mutationPendingRef.current = false;
      setUpdatingEmail(false);
    }
  };

  const handleSetFlags = async (emailId, changes) => {
    if (mutationPendingRef.current) return;
    const version = mailboxVersionRef.current;
    mutationPendingRef.current = true;
    setUpdatingEmail(true);
    const patch = {
      ...(changes.seen !== undefined && { read: changes.seen }),
      ...(changes.flagged !== undefined && { flagged: changes.flagged })
    };
    try {
      const res = await fetchWithCSRF(`${API}/api/mail/flags/${emailId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: activeFolder, ...changes })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Impossible de mettre à jour l'email");
      if (version !== mailboxVersionRef.current) return;
      listRequestRef.current?.abort();
      setLoading(false);
      setLoadingMoreEmails(false);
      setEmails(prev => prev.map(e => (e.id === emailId ? { ...e, ...patch } : e)));
      setSelectedEmail(prev => (prev?.id === emailId ? { ...prev, ...patch } : prev));
      if (mailFilter !== 'all') loadEmails();
    } catch (e) {
      toast({ title: "Erreur", description: e.message, status: "error", duration: 3000 });
    } finally {
      mutationPendingRef.current = false;
      setUpdatingEmail(false);
    }
  };

  const handleBulkAction = async (action) => {
    if (mutationPendingRef.current || checkedEmailIds.length === 0) return;
    const ids = [...checkedEmailIds];
    if (action === 'delete' && !window.confirm(
      ['TRASH', 'SPAM'].includes(activeFolder)
        ? `Supprimer définitivement ${ids.length} message(s) ?`
        : `Déplacer ${ids.length} message(s) dans la corbeille ?`
    )) return;
    const version = mailboxVersionRef.current;
    mutationPendingRef.current = true;
    setUpdatingEmail(true);
    const succeeded = [];
    const failures = [];
    try {
      for (const id of ids) {
        try {
          const endpoint = action === 'delete' ? `delete/${id}?folder=${encodeURIComponent(activeFolder)}`
            : action === 'archive' ? `move/${id}` : `flags/${id}`;
          const response = await fetchWithCSRF(`${API}/api/mail/${endpoint}`, {
            method: action === 'delete' ? 'DELETE' : 'POST',
            ...(action !== 'delete' && { body: JSON.stringify(action === 'archive'
              ? { fromFolder: activeFolder, toFolder: 'ARCHIVE' }
              : { folder: activeFolder, seen: action === 'read' }) })
          });
          if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.error || `HTTP ${response.status}`);
          }
          succeeded.push(id);
        } catch (error) {
          console.error(`Action groupée sur le message ${id}:`, error);
          failures.push({ id, error: error.message });
        }
      }
      if (version === mailboxVersionRef.current) {
        if (succeeded.includes(selectedEmailIdRef.current)) closeReader();
        setCheckedEmailIds(failures.map(failure => failure.id));
        await loadEmails();
      }
      toast({
        title: failures.length ? 'Action groupée partiellement terminée' : 'Action groupée terminée',
        description: `${succeeded.length}/${ids.length} message(s) traité(s).${failures.length ? ` Échecs : ${failures.map(f => `${f.id} (${f.error})`).join(', ')}` : ''}`,
        status: failures.length ? 'warning' : 'success',
        duration: failures.length ? 8000 : 3000,
        isClosable: true
      });
    } finally {
      mutationPendingRef.current = false;
      setUpdatingEmail(false);
    }
  };

  // Lire un email complet
  const handleReadEmail = async (email) => {
    // Si c'est un brouillon, ouvrir le compositeur avec les données du brouillon
    if (activeFolder === 'DRAFTS') {
      loadDraft(email);
      return;
    }
    
    readRequestRef.current?.abort();
    const controller = new AbortController();
    readRequestRef.current = controller;
    selectedEmailIdRef.current = email.id;
    setSelectedEmail(email);
    setReadingEmail(true);
    setReadError('');
    
    try {
      const res = await fetchWithCSRF(`${API}/api/mail/read/${email.id}?folder=${encodeURIComponent(activeFolder)}`, {
        method: 'GET',
        signal: controller.signal
      });
      
      if (res.ok) {
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!data.email) throw new Error("Le contenu de l'email est indisponible");
        setSelectedEmail({ ...data.email, read: true });
        
        // Mettre à jour le statut "lu" dans la liste
        setEmails(prev => prev.map(e => 
          e.id === email.id ? { ...e, read: true } : e
        ));
        if (mailFilter === 'unread') loadEmails();
      } else {
        const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
        throw new Error(data?.error || `Impossible de charger l'email (HTTP ${res.status}). Réessayez dans quelques instants.`);
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      console.error("Erreur lecture email:", e);
      setReadError(e.message || "Impossible de charger l'email");
    } finally {
      if (!controller.signal.aborted) {
        readRequestRef.current = null;
        setReadingEmail(false);
      }
    }
  };

  const formatQuoteDate = (value) => (value
    ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
    : '');

  // Citation en texte échappé : jamais de HTML tiers injecté dans l'éditeur
  const buildQuotedHtml = (email) => {
    const original = plainTextToHtml(email.body || '');
    return `<blockquote style="margin:0 0 0 4px;padding-left:12px;border-left:3px solid #ccc;color:#555;">${original}</blockquote>`;
  };

  const openReply = useCallback((replyAll = false) => {
    if (!selectedEmail || readingEmail || readError) return;

    const ownEmail = String(emailAccount || deducedEmail || '').trim().toLowerCase();
    const extractAddresses = (value) => String(value || '').match(/[^\s<>,;"']+@[^\s<>,;"']+\.[^\s<>,;"']+/g) || [];
    const ccAddresses = replyAll
      ? [...new Set([...extractAddresses(selectedEmail.to), ...extractAddresses(selectedEmail.cc)]
        .map((address) => address.toLowerCase())
        .filter((address) => address !== ownEmail && address !== String(selectedEmail.from || '').toLowerCase()))]
      : [];

    const fromName = selectedEmail.fromName || selectedEmail.from;
    const subject = /^re\s*:/i.test(selectedEmail.subject || '') ? selectedEmail.subject : `Re: ${selectedEmail.subject}`;

    beginCompose({
      to: selectedEmail.from,
      cc: ccAddresses.join(', '),
      subject,
      body: `<div><br></div><div>Le ${escapeHtml(formatQuoteDate(selectedEmail.date))}, ${escapeHtml(fromName)} a écrit :</div>${buildQuotedHtml(selectedEmail)}`
    });
  }, [selectedEmail, readingEmail, readError, emailAccount, deducedEmail, beginCompose]);

  const openForward = useCallback(async () => {
    if (!selectedEmail || readingEmail || readError || attachmentRequestRef.current) return;
    const emailToForward = selectedEmail;
    const controller = new AbortController();
    attachmentRequestRef.current = controller;
    setAttachmentBusy(true);
    try {
      const attachments = [];
      for (const attachment of emailToForward.attachments || []) {
        attachments.push(await loadAttachmentContent(attachment, controller.signal));
        if (controller.signal.aborted) return;
      }

    const fromName = emailToForward.fromName || emailToForward.from;
    const subject = /^(fwd|tr)\s*:/i.test(emailToForward.subject || '') ? emailToForward.subject : `Fwd: ${emailToForward.subject}`;
    const header = [
      '---------- Message transféré ----------',
      `De : ${fromName}`,
      `Date : ${formatQuoteDate(emailToForward.date)}`,
      `Objet : ${emailToForward.subject || ''}`,
      `À : ${emailToForward.to || ''}`
    ].map((line) => escapeHtml(line)).join('<br>');

    beginCompose({
      subject,
      body: `<div><br></div><div>${header}</div><div><br></div>${buildQuotedHtml(emailToForward)}`,
      attachments
    });
    } catch (error) {
      if (!controller.signal.aborted) toast({ title: 'Transfert impossible', description: `${error.message} Aucune pièce jointe n’a été retirée du message original.`, status: 'error' });
    } finally {
      attachmentRequestRef.current = null;
      if (!controller.signal.aborted) setAttachmentBusy(false);
    }
  }, [selectedEmail, readingEmail, readError, beginCompose, loadAttachmentContent, toast]);
  // Filtrer les emails par recherche
  const sourceEmails = activeFolder === 'DRAFTS' ? drafts : emails;
  
  const filteredEmails = sourceEmails.filter(email => {
    const q = searchQuery.toLowerCase();
    
    // Pour les brouillons
    if (activeFolder === 'DRAFTS') {
      return (
        email.subject?.toLowerCase().includes(q) ||
        email.to?.toLowerCase().includes(q) ||
        email.body?.toLowerCase().includes(q)
      );
    }
    
    // Emails serveur : déjà filtrés par la recherche IMAP
    return true;
  });
  const folderCount = activeFolder === 'DRAFTS' ? drafts.length : totalEmails;

  const renderFolders = (collapsed = false) => (
    <VStack as="nav" aria-label="Dossiers RétroMail" spacing={1} align="stretch" flex={1} minH={0} overflowY="auto">
      {folderOptions.map((folder) => {
        const FolderIcon = folder.icon;
        const isActive = activeFolder === folder.key;
        return (
          <Button
            key={folder.key}
            onClick={() => changeFolder(folder.key)}
            aria-label={folder.label}
            aria-current={isActive ? 'page' : undefined}
            title={collapsed ? folder.label : undefined}
            variant="ghost"
            justifyContent={collapsed ? 'center' : 'space-between'}
            color={isActive ? 'white' : 'gray.400'}
            bg={isActive ? 'rbe.500' : 'transparent'}
            _hover={{ bg: isActive ? 'rbe.600' : 'whiteAlpha.100', color: 'white' }}
            fontWeight={isActive ? '600' : 'normal'}
            borderRadius="lg"
            px={3}
            minH="48px"
            flexShrink={0}
          >
            <HStack spacing={3}>
              <FolderIcon size={20} />
              {!collapsed && <Text fontSize="sm">{folder.label}</Text>}
            </HStack>
            {!collapsed && isActive && (
              <Badge borderRadius="full" fontSize="xs" px={2} bg="whiteAlpha.300" color="white">
                {folderCount}
              </Badge>
            )}
          </Button>
        );
      })}
      <Box mt="auto" pt={3} borderTop="1px solid" borderColor="whiteAlpha.200">
        <Button
          leftIcon={<FiLogOut />}
          aria-label="Retour dans l'URBEX"
          onClick={() => { onFoldersClose(); navigate('/dashboard'); }}
          variant="ghost"
          color="white"
          _hover={{ bg: 'whiteAlpha.100' }}
          justifyContent={collapsed ? 'center' : 'flex-start'}
          minH="48px"
          w="full"
        >
          {!collapsed && "Retour dans l'URBEX"}
        </Button>
      </Box>
    </VStack>
  );

  // Écran de chargement initial
  if (connectionLoading) {
    return (
      <Box p={0}>
        <Center minH="60vh">
          <VStack spacing={4}>
            <Spinner size="xl" color="rbe.500" />
            <Text color="gray.600">Vérification de la connexion...</Text>
          </VStack>
        </Center>
      </Box>
    );
  }

  // Écran de connexion
  if (!isConnected) {
    return (
      <Box>
        {/* Header Carbone RétroBus */}
        <Flex
          bg="gray.900"
          color="white"
          minH={{ base: "80px", md: "100px" }}
          px={{ base: 3, md: 5 }}
          align="center"
          justify="space-between"
          borderBottom="3px solid"
          borderColor="rbe.500"
        >
          <HStack spacing={3}>
            <Image 
              src={retromailLogo} 
              alt="RétroMail Logo" 
              h={{ base: "50px", md: "110px" }}
            />
          </HStack>
          <Badge colorScheme="rbe" variant="subtle" flexShrink={0}>
            le Courrier Electronique de l'Association RétroBus
          </Badge>
        </Flex>
        
        {/* Zone de connexion avec effet glass */}
        <Flex
          minH={{ base: "calc(100vh - 80px)", md: "calc(100vh - 100px)" }}
          bg="gray.100"
          align="center"
          justify="center"
          position="relative"
          _before={{
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            bgGradient: 'linear(to-br, rbe.50, blue.50)',
            opacity: 0,
            zIndex: 0
          }}
        >
          {/* Card de connexion avec effet glass */}
          <VStack
            spacing={5}
            bg="whiteAlpha.700"
            backdropFilter="blur(20px) saturate(180%)"
            p={{ base: 6, md: 8 }}
            borderRadius="2xl"
            shadow="2xl"
            w={{ base: '90%', sm: '460px' }}
            maxW="460px"
            zIndex={1}
            position="relative"
            border="1px solid"
            borderColor="whiteAlpha.500"
          >
            <VStack spacing={2} w="full">
              <Image 
                src={retromailLoginLogo} 
                alt="RétroMail" 
                h={{ base: "60px", md: "80px" }}
                objectFit="contain"
              />
              <Text fontSize={{ base: "sm", md: "md" }} color="gray.600" textAlign="center">
                Accédez à votre messagerie RétroBus
              </Text>
            </VStack>

            <VStack spacing={{ base: 3, md: 4 }} align="stretch" w="full">
              <FormControl>
                <FormLabel color="gray.700" fontWeight="600">Identifiant de messagerie</FormLabel>
                <InputGroup size={{ base: "md", md: "md" }}>
                  <Input 
                    type="text"
                    name="email"
                    autoComplete="username"
                    placeholder="matricule"
                    value={emailAccount.includes('@') ? emailAccount.split('@')[0] : emailAccount}
                    onChange={(e) => {
                      setEmailAccount(e.target.value);
                      setShowAutoConnectSuggest(false);
                    }}
                    bg="white"
                    borderRightRadius={0}
                    _focus={{ borderColor: "rbe.500", boxShadow: "0 0 0 1px var(--chakra-colors-rbe-500)" }}
                  />
                  <InputRightAddon 
                    bg="gray.100" 
                    color="gray.700"
                    fontWeight="500"
                    children="@association-rbe.fr"
                  />
                </InputGroup>
                {deducedEmail && (
                  <Text mt={2} fontSize="sm" color="gray.600">
                    Connexion a : <Text as="span" fontWeight="600">{deducedEmail}</Text>
                  </Text>
                )}
              </FormControl>

              <FormControl>
                <FormLabel color="gray.700" fontWeight="600">Mot de passe</FormLabel>
                <InputGroup>
                  <Input 
                    type={showMailPassword ? 'text' : 'password'}
                    name="password"
                    placeholder="••••••••"
                    value={password}
                    autoComplete="current-password"
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyPress={(e) => {
                      if (e.key === 'Enter') handleConnect();
                    }}
                    bg="white"
                    _focus={{ borderColor: "rbe.500", boxShadow: "0 0 0 1px var(--chakra-colors-rbe-500)" }}
                  />
                  <InputRightElement>
                    <IconButton
                      aria-label={showMailPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      icon={showMailPassword ? <FiEyeOff /> : <FiEye />}
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowMailPassword((visible) => !visible)}
                    />
                  </InputRightElement>
                </InputGroup>
              </FormControl>

              <Link 
                as="button"
                fontSize="sm" 
                color="rbe.600" 
                textAlign="center"
                _hover={{ color: "rbe.700", textDecoration: "underline" }}
                onClick={onForgotPasswordOpen}
              >
                Mot de passe ou identifiant oublié ?
              </Link>

              <Button 
                colorScheme="rbe" 
                onClick={handleConnect}
                isLoading={loading}
                leftIcon={<FiMail />}
                size="lg"
                w="full"
                mt={2}
              >
                Se connecter
              </Button>

              <Divider />

              <Text fontSize="xs" color="gray.600" textAlign="center">
                ℹ️ Connexion sécurisée<br />
              </Text>
            </VStack>
          </VStack>
        </Flex>

        {/* Modal - Mot de passe oublié */}
        <Modal isOpen={isForgotPasswordOpen} onClose={onForgotPasswordClose} size="md" isCentered>
          <ModalOverlay />
          <ModalContent>
            <ModalHeader textAlign="center">Mot de passe oublié</ModalHeader>
            <ModalCloseButton />
            <ModalBody pb={6}>
              <VStack spacing={4}>
                <Text textAlign="center" fontSize="md">
                  Contacter le Président
                </Text>
                <Text 
                  textAlign="center" 
                  fontSize="2xl" 
                  fontWeight="bold" 
                  color="rbe.500"
                >
                  07 60 82 11 62
                </Text>
              </VStack>
            </ModalBody>
            <ModalFooter justifyContent="center">
              <Button colorScheme="rbe" onClick={onForgotPasswordClose}>
                Fermer
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>

        <Modal isOpen={isPasswordChangeNoticeOpen} onClose={onPasswordChangeNoticeClose} size="md" isCentered>
          <ModalOverlay />
          <ModalContent>
            <ModalHeader textAlign="center">Mise a jour du mot de passe</ModalHeader>
            <ModalCloseButton />
            <ModalBody>
              <VStack spacing={4} align="stretch">
                <Text>
                  Pour renforcer la securite de RétroMail, nous vous recommandons de modifier votre mot de passe de messagerie.
                </Text>
                <Text fontSize="sm" color="gray.600">
                  Ce mot de passe est gere par Infomaniak. Contactez le President afin de recevoir la procedure de modification.
                </Text>
              </VStack>
            </ModalBody>
            <ModalFooter justifyContent="space-between">
              <Button
                variant="ghost"
                onClick={() => {
                  localStorage.setItem(mailPasswordChangeNoticeKey, 'acknowledged');
                  onPasswordChangeNoticeClose();
                }}
              >
                J'ai pris connaissance
              </Button>
              <Button
                colorScheme="rbe"
                onClick={() => {
                  onPasswordChangeNoticeClose();
                  onForgotPasswordOpen();
                }}
              >
                Contacter le President
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>

        <Modal
          isOpen={isRetromailPasswordResetOpen}
          onClose={() => {}}
          closeOnOverlayClick={false}
          closeOnEsc={false}
          size="md"
          isCentered
        >
          <ModalOverlay />
          <ModalContent>
            <ModalHeader textAlign="center">Choisissez votre nouveau mot de passe</ModalHeader>
            <ModalBody>
              <VStack spacing={4} align="stretch">
                <Text>
                  Votre mot de passe provisoire a été validé. Définissez maintenant le mot de passe personnel de votre boîte RétroMail.
                </Text>
                <FormControl isRequired>
                  <FormLabel>Nouveau mot de passe</FormLabel>
                  <InputGroup>
                    <Input
                      type={showNewMailPassword ? 'text' : 'password'}
                      value={newMailPassword}
                      onChange={(event) => setNewMailPassword(event.target.value)}
                      autoComplete="new-password"
                    />
                    <InputRightElement>
                      <IconButton
                        size="sm"
                        variant="ghost"
                        icon={showNewMailPassword ? <FiEyeOff /> : <FiEye />}
                        onClick={() => setShowNewMailPassword((visible) => !visible)}
                        aria-label={showNewMailPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      />
                    </InputRightElement>
                  </InputGroup>
                  <Text mt={1} fontSize="sm" color="gray.600">Au moins 12 caractères.</Text>
                </FormControl>
                <FormControl isRequired>
                  <FormLabel>Saisir à nouveau</FormLabel>
                  <Input
                    type={showNewMailPassword ? 'text' : 'password'}
                    value={newMailPasswordConfirmation}
                    onChange={(event) => setNewMailPasswordConfirmation(event.target.value)}
                    autoComplete="new-password"
                  />
                </FormControl>
              </VStack>
            </ModalBody>
            <ModalFooter>
              <Button
                colorScheme="rbe"
                onClick={handleCompleteMailPasswordReset}
                isLoading={isCompletingMailPasswordReset}
                loadingText="Mise à jour..."
                w="full"
              >
                Enregistrer mon nouveau mot de passe
              </Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </Box>
    );
  }

  // Interface mail principale
  return (
    <Box p={0} bg="gray.50" h="100dvh" overflow="hidden" display="flex" flexDirection="column">
      {/* Header */}
      <Flex
        boxShadow="sm"
        direction="row"
        flexShrink={0}
      >
        {/* Partie carbone gauche - alignée avec sidebar */}
        <Flex
          w={isSidebarCollapsed ? '60px' : '240px'}
          bg="#0f172a"
          transition="width 0.3s ease"
          display={{ base: 'none', md: 'flex' }}
          borderBottom="1px solid"
          borderColor="whiteAlpha.200"
          py={0.5}
          minH="75px"
          align="center"
          justify="center"
        >
          <Image 
            src={isSidebarCollapsed ? retromailMiniLogo : retromailLogo}
            alt="RétroMail" 
            h={isSidebarCollapsed ? "45px" : "75px"}
            transition="all 0.3s ease"
          />
        </Flex>
        
        {/* Partie blanche droite - contenu du header */}
        <Flex
          flex={1}
          minW={0}
          px={{ base: 2, md: 4 }}
          py={{ base: 2, md: 0.5 }}
          bg="white"
          borderBottom="1px solid"
          borderColor="gray.200"
          align="center"
          justify="space-between"
          minH="75px"
          direction={{ base: 'column', md: 'row' }}
          gap={2}
        >
          <HStack spacing={3} minW={0} w={{ base: 'full', md: 'auto' }} flex={1}>
            <Avatar
              name={`${user?.firstName || user?.prenom || ''} ${user?.lastName || user?.nom || ''}`.trim()}
              src={profilePhoto || undefined}
              size={{ base: 'sm', md: 'md' }}
              bg="rbe.500"
              color="white"
            />
            <VStack align="start" spacing={0} minW={0}>
              <Heading size={{ base: 'sm', md: 'md' }} color="gray.800" noOfLines={1}>
              {user?.firstName || user?.prenom || ''} {(user?.lastName || user?.nom || '').toUpperCase()}
              </Heading>
              <Text fontSize={{ base: 'xs', md: 'md' }} color="gray.500" noOfLines={1} maxW="full">
                {emailAccount}
              </Text>
            </VStack>
          </HStack>
          <HStack spacing={2} w={{ base: 'full', md: 'auto' }} flexShrink={0}>
            <Button
              ref={foldersButtonRef}
              leftIcon={<FiMenu />}
              size="sm"
              minH="44px"
              variant="outline"
              aria-label="Ouvrir les dossiers"
              aria-expanded={isFoldersOpen}
              onClick={onFoldersOpen}
              display={{ base: 'inline-flex', md: 'none' }}
            >
              Dossiers
            </Button>
            <IconButton
              icon={<FiRefreshCw />}
              aria-label="Actualiser les emails"
              size="sm"
              minH="44px"
              minW="44px"
              variant="ghost"
              onClick={() => loadEmails()}
              isLoading={loading}
              display={{ base: 'inline-flex', md: 'none' }}
            />
            <Button 
              leftIcon={<FiRefreshCw />} 
              size="sm"
              variant="ghost"
              onClick={() => loadEmails()}
              isLoading={loading}
              display={{ base: 'none', md: 'flex' }}
            >
              Actualiser
            </Button>
            <Button 
              leftIcon={<FiEdit />}
              colorScheme="rbe"
              size="sm"
              minH={{ base: '44px', md: '32px' }}
              flex={{ base: 1, md: 'initial' }}
              onClick={() => (isComposeOpen ? onComposeOpen() : beginCompose())}
            >
              Nouveau
            </Button>
            <Menu>
              <MenuButton as={IconButton} icon={<FiSettings />} size="sm" minH={{ base: '44px', md: '32px' }} minW={{ base: '44px', md: '32px' }} variant="ghost" aria-label="Paramètres" />
              <Portal>
                <MenuList zIndex="popover">
                  <MenuItem onClick={onSettingsOpen}>Paramètres</MenuItem>
                  <MenuItem color="red.500" onClick={handleDisconnect}>
                    Déconnecter
                  </MenuItem>
                </MenuList>
              </Portal>
            </Menu>
          </HStack>
        </Flex>
      </Flex>

      <Drawer isOpen={isFoldersOpen} placement="left" onClose={onFoldersClose} finalFocusRef={foldersButtonRef}>
        <DrawerOverlay />
        <DrawerContent bg="gray.900" color="white" maxW="min(320px, 100vw)">
          <DrawerCloseButton aria-label="Fermer les dossiers" />
          <DrawerHeader borderBottomWidth="1px" borderColor="whiteAlpha.200">Dossiers RétroMail</DrawerHeader>
          <DrawerBody p={3} display="flex" minH={0} overflow="hidden">{renderFolders()}</DrawerBody>
        </DrawerContent>
      </Drawer>

      {/* Layout principal avec sidebar */}
      <Flex 
        gap={0}
        align="stretch" 
        flex="1"
        minH={0}
        overflow="hidden"
        direction="row"
        bg="gray.50"
      >
        {/* Sidebar - Dossiers */}
        <Box
          w={isSidebarCollapsed ? '60px' : '240px'}
          flexShrink={0}
          display={{ base: 'none', md: 'block' }}
          transition="width 0.3s ease"
          overflow="hidden"
          bg="#0f172a"
          position="relative"
          h="full"
          minH={0}
        >
          <VStack 
            spacing={1} 
            align="stretch" 
            p={3}
            h="full"
          >
            <Button
              leftIcon={<FiMenu />}
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              size="sm"
              variant="ghost"
              color="white"
              aria-label={isSidebarCollapsed ? 'Développer les dossiers' : 'Réduire les dossiers'}
              _hover={{ bg: 'whiteAlpha.100', color: 'white' }}
              justifyContent={isSidebarCollapsed ? 'center' : 'flex-start'}
              mb={2}
            >
              {!isSidebarCollapsed && 'Menu'}
            </Button>
            
            <Divider borderColor="whiteAlpha.200" my={2} />
            
            {renderFolders(isSidebarCollapsed)}
          </VStack>
        </Box>

        {/* Bloc principal unifié */}
        <Box 
          flex={1}
          bg="white"
          h="full"
          minH={0}
          minW={0}
          position="relative"
        >
          <Flex h="full" minH={0} direction="row">
            {/* Liste des emails */}
            <Box 
              w={{ base: 'full', md: '420px' }}
              display={{ base: selectedEmail ? 'none' : 'block', md: 'block' }}
              borderRight="1px"
              borderColor="gray.200"
              overflowY="auto"
              h="full"
              minH={0}
              bg="white"
            >
            <Box position="sticky" top={0} zIndex={2} bg="white" p={4} borderBottom="1px" borderColor="gray.200">
              <HStack spacing={2} mb={3}>
                <Input 
                  placeholder="Rechercher dans les emails" 
                  size="md"
                  value={searchQuery}
                  onChange={(e) => changeSearch(e.target.value)}
                  borderRadius="lg"
                  border="1px"
                  borderColor="gray.300"
                  _hover={{ borderColor: 'gray.400' }}
                  _focus={{ borderColor: 'rbe.500', boxShadow: '0 0 0 1px #d30c4c' }}
                  leftElement={<FiMail color="gray.400" />}
                />
                {searchQuery && (
                  <IconButton
                    icon={<FiX />}
                    aria-label="Effacer"
                    size="sm"
                    variant="ghost"
                    onClick={() => changeSearch('')}
                  />
                )}
              </HStack>
              {activeFolder !== 'DRAFTS' && (
                <Select aria-label="Filtrer les emails" size="sm" mb={3} value={mailFilter} onChange={(event) => changeFilter(event.target.value)}>
                  <option value="all">Tous les messages</option>
                  <option value="unread">Non lus</option>
                  <option value="starred">Étoilés</option>
                  <option value="attachments">Avec pièces jointes</option>
                </Select>
              )}
              <HStack justify="space-between" fontSize="sm" color="gray.600">
                <Text fontWeight="500">{activeFolderLabel}</Text>
                <Text fontSize="xs" color="gray.500">{filteredEmails.length} / {folderCount}</Text>
              </HStack>
              {activeFolder !== 'DRAFTS' && emails.length > 0 && (
                <VStack align="stretch" spacing={2} mt={3}>
                  <Checkbox
                    isChecked={emails.every(email => checkedEmailIds.includes(email.id))}
                    isIndeterminate={checkedEmailIds.length > 0 && !emails.every(email => checkedEmailIds.includes(email.id))}
                    isDisabled={updatingEmail || loading}
                    onChange={(event) => setCheckedEmailIds(event.target.checked ? emails.map(email => email.id) : [])}
                    colorScheme="rbe"
                    size="sm"
                  >
                    Sélectionner les messages affichés
                  </Checkbox>
                  {checkedEmailIds.length > 0 && (
                    <>
                      <Text fontSize="xs">{checkedEmailIds.length} sélectionné(s)</Text>
                      <Flex wrap="wrap" gap={2} as="fieldset" disabled={updatingEmail}>
                        <Button size="xs" onClick={() => handleBulkAction('read')}>Marquer lus</Button>
                        <Button size="xs" onClick={() => handleBulkAction('unread')}>Marquer non lus</Button>
                        <Button size="xs" isDisabled={activeFolder === 'ARCHIVE'} onClick={() => handleBulkAction('archive')}>Archiver la sélection</Button>
                        <Button size="xs" colorScheme="red" variant="outline" onClick={() => handleBulkAction('delete')}>Supprimer la sélection</Button>
                      </Flex>
                      {updatingEmail && <Text role="status" fontSize="xs">Traitement de la sélection…</Text>}
                    </>
                  )}
                </VStack>
              )}
            </Box>

          {listError && (
            <Alert status="error" flexWrap="wrap" gap={2}>
              <AlertIcon />
              <Text flex={1} fontSize="sm">{listError}</Text>
              <Button size="sm" onClick={() => loadEmails(listRetryOffsetRef.current)}>Réessayer</Button>
            </Alert>
          )}
          {loading ? (
            <Center p={6}>
              <Spinner color="rbe.500" />
            </Center>
          ) : filteredEmails.length === 0 && !listError ? (
            <Center p={6}>
              <VStack spacing={2}>
                <Text color="gray.600">
                  {activeFolder === 'DRAFTS' ? 'Aucun brouillon' : 
                   activeFolder === 'SENT' ? 'Aucun email envoyé' :
                   activeFolder === 'TRASH' ? 'Corbeille vide' : 
                   'Aucun email'}
                </Text>
                {activeFolder === 'DRAFTS' && (
                  <Text fontSize="xs" color="gray.500">
                    Les brouillons sont sauvegardés automatiquement
                  </Text>
                )}
              </VStack>
            </Center>
          ) : (
            <VStack align="stretch" spacing={0}>
              {filteredEmails.map((email) => {
                // Adapter l'affichage selon le type (brouillon ou email normal)
                const isDraft = activeFolder === 'DRAFTS';
                const isSent = activeFolder === 'SENT';
                const senderIdentity = resolveMailIdentity(email.from, email.fromName, mailContactsByEmail);
                const displayName = isDraft
                  ? email.to
                  : isSent
                    ? email.to || email.cc || email.bcc || email.from || ''
                    : senderIdentity.name;
                const displaySubName = isDraft || isSent
                  ? null
                  : senderIdentity.name !== email.from ? email.from : null;
                
                return (
                <Box
                  key={email.id}
                  cursor="pointer"
                  onClick={(event) => {
                    if (event.target.closest('button, input, label')) return;
                    handleReadEmail(email);
                  }}
                  bg={selectedEmail?.id === email.id ? '#fef2f2' : 'white'}
                  borderBottom="1px"
                  borderColor="gray.100"
                  _hover={{ 
                    bg: 'gray.50'
                  }}
                  transition="all 0.15s"
                  px={4}
                  py={3}
                >
                  <Flex justify="space-between" align="center" mb={2}>
                    <HStack spacing={3} flex="1" minW="0">
                      {!isDraft && (
                        <Checkbox
                          aria-label={`Sélectionner ${email.subject || '(Sans objet)'}`}
                          isChecked={checkedEmailIds.includes(email.id)}
                          isDisabled={updatingEmail}
                          colorScheme="rbe"
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => setCheckedEmailIds(previous => event.target.checked
                            ? [...previous, email.id] : previous.filter(id => id !== email.id))}
                        />
                      )}
                      <Avatar 
                        size="md" 
                        name={displayName} 
                        src={isDraft || isSent ? undefined : senderIdentity.avatar}
                        bg={email.read ? 'gray.400' : '#d30c4c'}
                        color="white"
                      />
                      <VStack align="start" spacing={0} flex="1" minW="0">
                        <HStack spacing={2}>
                          <Text fontWeight={email.read ? '400' : '700'} fontSize="sm" noOfLines={1} color="gray.900">
                            {isDraft ? `À: ${displayName}` : displayName}
                          </Text>
                          {!email.read && (
                            <Badge colorScheme="blue" fontSize="2xs" borderRadius="full" px={2} bg="#3b82f6" color="white">
                              NOUVEAU
                            </Badge>
                          )}
                          {isDraft && <Badge colorScheme="purple" fontSize="2xs" borderRadius="full" px={2}>Brouillon</Badge>}
                        </HStack>
                        {displaySubName && (
                          <Text fontSize="xs" color="gray.500" noOfLines={1}>
                            {displaySubName}
                          </Text>
                        )}
                      </VStack>
                    </HStack>
                    <HStack spacing={1} flexShrink={0}>
                      {!isDraft && (
                        <IconButton
                          icon={<FiStar fill={email.flagged ? 'currentColor' : 'none'} />}
                          aria-label={email.flagged ? "Retirer l'étoile" : 'Ajouter une étoile'}
                          aria-pressed={Boolean(email.flagged)}
                          size="xs" variant="ghost" color={email.flagged ? 'orange.500' : 'gray.500'}
                          isDisabled={updatingEmail}
                          onClick={(event) => { event.stopPropagation(); handleSetFlags(email.id, { flagged: !email.flagged }); }}
                        />
                      )}
                      <Text fontSize="xs" color="gray.500">
                        {email.date ? new Date(email.date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }) : ''}
                      </Text>
                      <IconButton
                        icon={<FiTrash2 />}
                        aria-label={isDraft ? 'Supprimer le brouillon' : 'Supprimer l’email'}
                        size="xs"
                        variant="ghost"
                        colorScheme="red"
                        isDisabled={updatingEmail}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (isDraft) {
                            if (window.confirm('Supprimer ce brouillon ?')) deleteDraft(email.id);
                          } else {
                            handleDeleteEmail(email.id, activeFolder);
                          }
                        }}
                      />
                    </HStack>
                  </Flex>
                  <Button
                    variant="link" color="gray.900" fontWeight={email.read ? '400' : '600'} fontSize="sm"
                    display="block" maxW="full" textAlign="left" mb={1} pl="52px"
                    aria-label={`Ouvrir ${email.subject || '(Sans objet)'}`}
                    onClick={(event) => { event.stopPropagation(); handleReadEmail(email); }}
                  >
                    <Text noOfLines={1}>{email.subject || "(Sans objet)"}</Text>
                  </Button>
                  <HStack pl="52px" spacing={2}>
                    <Text fontSize="sm" color="gray.600" noOfLines={1} flex={1}>
                      {email.preview || email.body?.substring(0, 100) || ""}
                    </Text>
                    {(email.hasAttachments || email.attachments?.length > 0) && (
                      <FiPaperclip color="gray" size={14} />
                    )}
                  </HStack>
                </Box>
                );
              })}
              {activeFolder !== 'DRAFTS' && hasMoreEmails && (
                <Box p={4} borderTop="1px solid" borderColor="gray.100">
                  <Button
                    w="full"
                    variant="outline"
                    colorScheme="rbe"
                    onClick={() => loadEmails(emails.length)}
                    isLoading={loadingMoreEmails}
                    loadingText="Chargement..."
                  >
                    Charger les messages plus anciens
                  </Button>
                </Box>
              )}
            </VStack>
          )}
          </Box>

          {/* Lecteur d'email */}
          <Box 
            flex="1"
            display={{ base: selectedEmail ? 'block' : 'none', md: 'block' }}
            h="full"
            minH={0}
            minW={0}
            bg="white"
          >
            {!selectedEmail ? (
              <Center h="100%" bg="gray.50">
                <VStack spacing={4}>
                  <Box p={4} bg="white" borderRadius="full" boxShadow="lg">
                    <FiMail size={48} color="#9ca3af" />
                  </Box>
                  <Text color="gray.600" fontSize="lg">Sélectionnez un email pour le lire</Text>
                </VStack>
              </Center>
          ) : (
            <Box key={`${activeFolder}:${selectedEmail.id}`} h="full" overflowY="auto" aria-label="Lecture du message" role="region">
              {/* En-tête de l'email */}
              <Box bg="white" p={4} borderBottom="1px" borderColor="gray.200">
                <Flex justify="space-between" align="start" mb={4} gap={2}>
                  <IconButton
                    display={{ base: 'inline-flex', md: 'none' }}
                    icon={<FiChevronLeft />}
                    size="sm"
                    minH="44px"
                    minW="44px"
                    variant="ghost"
                    aria-label="Retour a la liste"
                    onClick={closeReader}
                  />
                  <Heading size={{ base: "md", md: "lg" }} flex="1" color="gray.800">
                    {selectedEmail.subject || "(Sans objet)"}
                  </Heading>
                </Flex>
                <HStack spacing={3} align="start">
                  <Avatar size="md" name={selectedSenderIdentity.name} src={selectedSenderIdentity.avatar} bg="rbe.500" />
                  <Box flex="1" minW="0">
                    <Text fontWeight="700" fontSize="md" color="gray.900">
                      {selectedSenderIdentity.name}
                    </Text>
                    {selectedSenderIdentity.name !== selectedEmail.from && (
                      <Text fontSize="sm" color="gray.600" overflowWrap="anywhere">
                        {selectedEmail.from}
                      </Text>
                    )}
                    {selectedEmail.to && (
                      <Text fontSize="sm" color="gray.600" mt={1} overflowWrap="anywhere">
                        À : {selectedEmail.to}
                      </Text>
                    )}
                    {selectedEmail.cc && (
                      <Text fontSize="sm" color="gray.600" mt={1} overflowWrap="anywhere">
                        Cc : {selectedEmail.cc}
                      </Text>
                    )}
                    {selectedEmail.bcc && (
                      <Text fontSize="sm" color="gray.600" mt={1} overflowWrap="anywhere">
                        Cci : {selectedEmail.bcc}
                      </Text>
                    )}
                    <Text fontSize="sm" color="gray.500" mt={1}>
                      {selectedEmail.date ? new Date(selectedEmail.date).toLocaleString('fr-FR', { 
                        dateStyle: 'long',
                        timeStyle: 'short'
                      }) : ''}
                    </Text>
                  </Box>
                </HStack>
              </Box>

              {/* Barre d'actions */}
              <Flex 
                as="fieldset"
                aria-label="Actions du message"
                disabled={readingEmail || Boolean(readError) || updatingEmail}
                minW={0}
                gap={2} 
                p={3} 
                bg="gray.50" 
                borderBottom="1px"
                borderColor="gray.200"
                wrap="wrap"
                flexShrink={0}
                justify={{ base: 'space-between', md: 'flex-start' }}
              >
                    <Button
                      leftIcon={<FiCornerUpLeft />}
                      size="sm"
                      minH="44px"
                      variant="outline"
                      colorScheme="rbe"
                      onClick={() => openReply(false)}
                      flex={{ base: 1, md: 'initial' }}
                    >
                      Répondre
                    </Button>
                    <Button
                      leftIcon={<FiCornerUpRight />}
                      size="sm"
                      minH="44px"
                      variant="outline"
                      onClick={openForward}
                      flex={{ base: 1, md: 'initial' }}
                    >
                      Transférer
                    </Button>
                    <Menu>
                      <MenuButton
                        as={Button}
                        size="sm"
                        minH="44px"
                        variant="ghost"
                        leftIcon={<FiMoreHorizontal />}
                        isDisabled={readingEmail || Boolean(readError) || updatingEmail}
                      >
                        Plus
                      </MenuButton>
                      <Portal>
                        <MenuList>
                          <MenuItem minH="44px" isDisabled={readingEmail || Boolean(readError) || updatingEmail} icon={<FiCornerUpLeft />} onClick={() => openReply(true)}>Répondre à tous</MenuItem>
                          <MenuItem minH="44px" isDisabled={activeFolder === 'ARCHIVE' || readingEmail || Boolean(readError) || updatingEmail} icon={<FiArchive />} onClick={() => handleMoveEmail(selectedEmail.id, 'ARCHIVE', 'Email archivé')}>Archiver</MenuItem>
                          <MenuItem minH="44px" isDisabled={activeFolder === 'INBOX' || readingEmail || Boolean(readError) || updatingEmail} icon={<FiInbox />} onClick={() => handleMoveEmail(selectedEmail.id, 'INBOX', 'Email remis dans la boîte de réception')}>Boîte de réception</MenuItem>
                          <MenuItem minH="44px" isDisabled={readingEmail || Boolean(readError) || updatingEmail} icon={<FiMail />} onClick={() => handleSetFlags(selectedEmail.id, { seen: false })}>Marquer comme non lu</MenuItem>
                          <MenuItem minH="44px" isDisabled={readingEmail || Boolean(readError) || updatingEmail} icon={<FiStar />} onClick={() => handleSetFlags(selectedEmail.id, { flagged: !selectedEmail.flagged })}>{selectedEmail.flagged ? "Retirer l'étoile" : "Ajouter une étoile"}</MenuItem>
                          <MenuItem minH="44px" isDisabled={readingEmail || Boolean(readError) || updatingEmail} icon={<FiTrash2 />} color="red.500" onClick={() => handleDeleteEmail(selectedEmail.id)}>Supprimer</MenuItem>
                        </MenuList>
                      </Portal>
                    </Menu>
              </Flex>

              <Box bg="white">
              {readingEmail ? (
                <Center p={6} role="status" gap={3}>
                  <Spinner color="rbe.500" />
                  <Text>Chargement du message…</Text>
                </Center>
              ) : readError ? (
                <Alert status="error" flexWrap="wrap" gap={2}>
                  <AlertIcon />
                  <Text flex={1}>{readError}</Text>
                  <Button size="sm" onClick={() => handleReadEmail(selectedEmail)}>Réessayer</Button>
                </Alert>
              ) : (
              <>
              {attachmentBusy && <Alert status="info"><Spinner size="sm" mr={3} />Chargement des pièces jointes…</Alert>}
              {selectedEmail.bodyTruncated && (
                <Alert status="info" flexWrap="wrap" gap={2}>
                  <AlertIcon />
                  <Text flex={1}>Le contenu dépasse la taille de l’aperçu. Le message complet reste disponible.</Text>
                  <Button size="sm" isDisabled={attachmentBusy} onClick={() => handleDownloadAttachment({ messageId: selectedEmail.id, part: 'source', folder: activeFolder, filename: `message-${selectedEmail.id}.eml`, contentType: 'message/rfc822' })}>Message original</Button>
                </Alert>
              )}
              {/* Contenu email */}
              <Box p={{ base: 4, md: 6 }} bg="white">
                {selectedEmail.html ? (
                  <iframe
                    title="Contenu du message"
                    sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
                    srcDoc={selectedEmail.html}
                    style={{
                      width: '100%',
                      minHeight: isMobile ? '58dvh' : '400px',
                      border: 'none',
                      backgroundColor: 'white',
                      borderRadius: '8px'
                    }}
                    onLoad={(event) => {
                      try {
                        const iframe = event.currentTarget;
                        const document = iframe.contentDocument;
                        if (!document) return;
                        document.querySelectorAll('a[href], area[href]').forEach((link) => {
                          link.target = '_blank';
                          link.rel = 'noopener noreferrer';
                        });

                        iframe._retromailResizeObserver?.disconnect();
                        const updateHeight = () => {
                          const height = Math.max(
                            document.body?.scrollHeight || 0,
                            document.documentElement?.scrollHeight || 0,
                            document.body?.offsetHeight || 0,
                            document.documentElement?.offsetHeight || 0
                          );
                          iframe.style.height = `${height}px`;
                        };

                        updateHeight();
                        if (window.ResizeObserver && document.body) {
                          const observer = new ResizeObserver(updateHeight);
                          observer.observe(document.body);
                          observer.observe(document.documentElement);
                          iframe._retromailResizeObserver = observer;
                        }
                        void loadInlineImages(document);
                      } catch (err) {
                        console.warn('Impossible d\'ajuster la hauteur de l\'iframe:', err);
                      }
                    }}
                  />
                ) : (
                  <Text whiteSpace="pre-wrap" fontSize={{ base: 'sm', md: 'md' }} lineHeight="1.8" color="gray.800">
                    {String(selectedEmail.body || "(Contenu vide)").split(/(https?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)}\]])/gi).map((part, index) =>
                      /^https?:\/\//i.test(part)
                        ? <Link key={index} href={part} target="_blank" rel="noopener noreferrer" color="rbe.600" textDecoration="underline">{part}</Link>
                        : part
                    )}
                  </Text>
                )}
              </Box>

              {selectedEmail.attachments && selectedEmail.attachments.length > 0 && (
                <Box p={6} pt={4} bg="gray.50" borderTop="1px" borderColor="gray.200">
                  <HStack spacing={2} mb={3} flexWrap="wrap">
                    <FiPaperclip size={18} />
                    <Text fontWeight="600" fontSize="md">
                      Pièces jointes ({selectedEmail.attachments.length})
                    </Text>
                    {selectedEmail.attachments.length > 1 && (
                      <Button size="sm" colorScheme="rbe" leftIcon={<FiDownload />} onClick={handleDownloadAttachmentsZip} isLoading={attachmentBusy}>
                        Télécharger toutes les PJ en ZIP
                      </Button>
                    )}
                  </HStack>
                    <VStack align="stretch" spacing={3}>
                      {selectedEmail.attachments.map((att, idx) => {
                        const canPreview = isPreviewable(att.contentType);
                        
                        return (
                          <Card key={idx} size="sm" bg="white" borderWidth="1px" borderColor="gray.200" borderRadius="lg">
                            <CardBody>
                              <Flex justify="space-between" align={{ base: 'stretch', md: 'center' }} gap={3} direction={{ base: 'column', md: 'row' }}>
                                <HStack spacing={3} flex={1} minW="0">
                                  <Box bg="rbe.50" p={2} borderRadius="md">
                                    <FiPaperclip color="var(--chakra-colors-rbe-600)" size={20} />
                                  </Box>
                                  <VStack align="start" spacing={0} minW="0">
                                    <Text fontSize="sm" fontWeight="600" noOfLines={1} color="gray.900">{att.filename}</Text>
                                    <Text fontSize="xs" color="gray.500">
                                      {att.contentType} • {(att.size / 1024).toFixed(1)} KB
                                    </Text>
                                  </VStack>
                                </HStack>
                                <HStack spacing={1} justify={{ base: 'flex-end', md: 'flex-start' }}>
                                  {canPreview && (
                                    <IconButton
                                      icon={<FiEye />}
                                      size="xs"
                                      colorScheme="blue"
                                      variant="ghost"
                                      onClick={() => handlePreviewAttachment(att)}
                                      isDisabled={attachmentBusy}
                                      aria-label="Aperçu"
                                      title="Aperçu"
                                    />
                                  )}
                                  <IconButton
                                    icon={<FiShare2 />}
                                    size="xs"
                                    colorScheme="green"
                                    variant="ghost"
                                    onClick={() => handleForwardAttachment(att)}
                                    isDisabled={attachmentBusy}
                                    aria-label="Transférer"
                                    title="Transférer"
                                  />
                                    <Button 
                                      size="xs" 
                                      colorScheme="rbe"
                                      leftIcon={<FiDownload />}
                                      onClick={() => handleDownloadAttachment(att)}
                                      isDisabled={attachmentBusy}
                                    >
                                      Télécharger
                                    </Button>
                                </HStack>
                              </Flex>
                            </CardBody>
                          </Card>
                        );
                      })}
                    </VStack>
                </Box>
              )}
              </>
              )}
              </Box>
            </Box>
          )}
        </Box>
        </Flex>
      </Box>
      </Flex>

      {/* Modal - Composer un email */}
      <ComposeModal
        isOpen={isComposeOpen}
        onClose={handleComposeClose}
        onDiscard={discardCompose}
        draftStatus={draftStatus}
        composeTo={composeTo}
        composeCc={composeCc}
        composeBcc={composeBcc}
        composeSubject={composeSubject}
        composeBody={composeBody}
        onComposeToChange={handleComposeToChange}
        onComposeCcChange={handleComposeCcChange}
        onComposeBccChange={handleComposeBccChange}
        onComposeSubjectChange={handleComposeSubjectChange}
        onComposeBodyChange={handleComposeBodyChange}
        composeAttachments={composeAttachments}
        onFileUpload={handleFileUpload}
        onRemoveAttachment={handleRemoveAttachment}
        onSendEmail={handleSendEmail}
        isSending={isSending}
        mailFont={mailFont}
        signature={signature}
        isNoReplyAccount={isNoReplyAccount}
        onOpenTemplates={onTemplatesOpen}
        onOpenTemplateEditor={onTemplateEditorOpen}
        conversationContext={aiConversationContext}
        conversationMessages={aiConversationMessages}
        contacts={mailContacts}
      />

      {/* Modal - Paramètres */}
      <Modal isOpen={isSettingsOpen} onClose={onSettingsClose} size="xl">
        <ModalOverlay />
        <ModalContent maxH="90vh" overflowY="auto">
          <ModalHeader>⚙️ Paramètres RétroMail</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={6} align="stretch">
              {/* Compte connecté */}
              <Box>
                <Heading size="sm" mb={3}>📧 Compte connecté</Heading>
                <VStack align="stretch" spacing={3}>
                  <Flex align="center" gap={2}>
                    <Badge colorScheme="green" fontSize="md" px={3} py={1}>
                      {emailAccount}
                    </Badge>
                  </Flex>
                  <Button 
                    size="sm" 
                    colorScheme="red" 
                    variant="outline"
                    leftIcon={<FiTrash2 />}
                    onClick={handleDisconnect}
                  >
                    🔌 Dissocier ce compte
                  </Button>
                  <Text fontSize="xs" color="gray.500">
                    ⚠️ Cette action révoquera l'accès à votre compte mail jusqu'à la prochaine connexion
                  </Text>
                </VStack>
              </Box>

              <Divider />

              {/* Identité */}
              <Box>
                <Heading size="sm" mb={3}>👤 Identité</Heading>
                <VStack spacing={4} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="sm">Nom d'affichage</FormLabel>
                    <Input value={mailDisplayName} isReadOnly bg="gray.50" />
                    <Text fontSize="xs" color="gray.500" mt={1}>
                      Format appliqué automatiquement à tous les emails envoyés.
                    </Text>
                  </FormControl>

                  <FormControl>
                    <FormLabel fontSize="sm">Photo de profil</FormLabel>
                    <VStack align="stretch" spacing={2}>
                      {profilePhoto ? (
                        <Flex gap={3} align="center">
                          <Avatar src={profilePhoto} size="lg" />
                          <VStack align="start" spacing={1} flex={1}>
                            <Text fontSize="xs" color="gray.600">Photo enregistrée</Text>
                            <HStack>
                              <Button
                                size="xs"
                                leftIcon={<FiEdit />}
                                onClick={onProfilePhotoCropOpen}
                              >
                                Modifier
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                colorScheme="red"
                                onClick={() => {
                                  setProfilePhoto('');
                                  localStorage.removeItem('mail_profilePhoto');
                                  toast({
                                    title: "Photo supprimée",
                                    status: "success",
                                    duration: 2000
                                  });
                                }}
                              >
                                Supprimer
                              </Button>
                            </HStack>
                          </VStack>
                        </Flex>
                      ) : (
                        <Button
                          leftIcon={<FiPaperclip />}
                          onClick={onProfilePhotoCropOpen}
                          variant="outline"
                        >
                          📸 Ajouter une photo de profil
                        </Button>
                      )}
                      <Text fontSize="xs" color="gray.500">
                        � Votre photo sera envoyée avec vos emails (support limité selon le client mail)
                      </Text>
                    </VStack>
                  </FormControl>
                </VStack>
              </Box>

              <Divider />

              {/* Signature */}
              <Box>
                <Heading size="sm" mb={3}>✍️ Signature</Heading>
                <VStack spacing={4} align="stretch">
                  <FormControl>
                    <FormLabel fontSize="sm">Votre signature</FormLabel>
                    <Box
                      ref={setSignatureEditorNode}
                      contentEditable
                      suppressContentEditableWarning
                      role="textbox"
                      aria-multiline="true"
                      aria-label="Signature email"
                      minH="180px"
                      p={3}
                      bg="white"
                      border="1px solid"
                      borderColor="gray.300"
                      borderRadius="md"
                      overflow="auto"
                      sx={{ '& img': { maxW: '100%', maxH: '160px', h: 'auto' } }}
                      onInput={(event) => saveSignature(event.currentTarget.innerHTML)}
                      onPaste={(event) => {
                        const pastedImage = Array.from(event.clipboardData.files).find((file) => file.type.startsWith('image/'));
                        if (!pastedImage) return;

                        event.preventDefault();
                        const editor = event.currentTarget;
                        imageFileToDataUrl(pastedImage, { maxDimension: 600, quality: 0.85 }).then((dataUrl) => {
                          editor.focus();
                          document.execCommand('insertImage', false, dataUrl);
                          saveSignature(editor.innerHTML);
                        }).catch(() => {
                          toast({ title: 'Image non ajoutée', status: 'error', duration: 3000 });
                        });
                      }}
                    />
                    <Text fontSize="xs" color="gray.500" mt={1}>
                      Collez directement du texte, une image ou les deux. La signature est ajoutée à la fin des messages.
                    </Text>
                  </FormControl>
                </VStack>
              </Box>

              <Divider />

              {/* Police d'écriture */}
              <Box>
                <Heading size="sm" mb={3}>🔤 Police d'écriture</Heading>
                <FormControl>
                  <FormLabel fontSize="sm">Police par défaut pour vos emails</FormLabel>
                  <Select 
                    value={mailFont}
                    onChange={(e) => {
                      setMailFont(e.target.value);
                      localStorage.setItem('mail_font', e.target.value);
                    }}
                  >
                    <option value="Arial">Arial</option>
                    <option value="Helvetica">Helvetica</option>
                    <option value="Times New Roman">Times New Roman</option>
                    <option value="Courier New">Courier New</option>
                    <option value="Georgia">Georgia</option>
                    <option value="Verdana">Verdana</option>
                    <option value="Comic Sans MS">Comic Sans MS</option>
                    <option value="Trebuchet MS">Trebuchet MS</option>
                    <option value="Calibri">Calibri</option>
                    <option value="Roboto">Roboto</option>
                  </Select>
                  <Text fontSize="sm" mt={2} fontFamily={mailFont}>
                    Aperçu : Ceci est un exemple de texte
                  </Text>
                </FormControl>
              </Box>

              <Divider />

              {/* Informations serveur */}
              <Box>
                <Heading size="sm" mb={3}>ℹ️ Informations</Heading>
                <Text fontSize="sm" color="gray.600">
                  • <strong>Serveur :</strong> Infomaniak (mail.infomaniak.com)
                  <br />
                  • <strong>Protocoles :</strong> IMAP 993 (SSL) + SMTP 587 (STARTTLS)
                  <br />
                  • <strong>Sécurité :</strong> Mots de passe chiffrés en mémoire
                  <br />
                  • <strong>Synchronisation :</strong> Temps réel
                </Text>
              </Box>
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button colorScheme="rbe" onClick={onSettingsClose}>
              Enregistrer et fermer
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Modal - Prévisualisation de pièce jointe */}
      <Modal isOpen={isPreviewOpen} onClose={() => { onPreviewClose(); setPreviewAttachment(null); }} size="6xl">
        <ModalOverlay />
        <ModalContent maxH="90vh">
          <ModalHeader>
            <Flex justify="space-between" align="center">
              <HStack spacing={3}>
                <FiEye />
                <VStack align="start" spacing={0}>
                  <Text>{previewAttachment?.filename || 'Aperçu'}</Text>
                  <Text fontSize="xs" fontWeight="normal" color="gray.500">
                    {previewAttachment?.contentType} • {previewAttachment ? (previewAttachment.size / 1024).toFixed(1) : 0} KB
                  </Text>
                </VStack>
              </HStack>
              <HStack>
                {previewAttachment?.content && (
                  <>
                    <Button
                      size="sm"
                      leftIcon={<FiShare2 />}
                      colorScheme="green"
                      variant="ghost"
                      onClick={() => {
                        handleForwardAttachment(previewAttachment);
                        onPreviewClose();
                      }}
                    >
                      Transférer
                    </Button>
                    <Button
                      size="sm"
                      leftIcon={<FiDownload />}
                      colorScheme="rbe"
                      onClick={() => handleDownloadAttachment(previewAttachment)}
                      isDisabled={attachmentBusy}
                    >
                      Télécharger
                    </Button>
                  </>
                )}
              </HStack>
            </Flex>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody overflowY="auto">
            {previewAttachment && previewAttachment.content ? (
              <Box>
                {/* Images */}
                {previewAttachment.contentType?.startsWith('image/') && (
                  <Center>
                    <img
                      src={`data:${previewAttachment.contentType};base64,${previewAttachment.content}`}
                      alt={previewAttachment.filename}
                      style={{ maxWidth: '100%', maxHeight: '70vh', objectFit: 'contain' }}
                    />
                  </Center>
                )}

                {/* PDFs */}
                {previewAttachment.contentType === 'application/pdf' && (
                  <Box w="100%" h="70vh">
                    <iframe
                      src={`data:application/pdf;base64,${previewAttachment.content}`}
                      width="100%"
                      height="100%"
                      style={{ border: 'none' }}
                      title={previewAttachment.filename}
                    />
                  </Box>
                )}

                {/* Texte / JSON */}
                {(previewAttachment.contentType?.startsWith('text/') || 
                  previewAttachment.contentType === 'application/json') && (
                  <Box
                    as="pre"
                    p={4}
                    bg="gray.50"
                    borderRadius="md"
                    fontSize="sm"
                    fontFamily="monospace"
                    overflowX="auto"
                    maxH="70vh"
                    overflowY="auto"
                  >
                    {(() => {
                      try {
                        const decoded = atob(previewAttachment.content);
                        return decoded;
                      } catch (e) {
                        return 'Erreur de décodage du contenu';
                      }
                    })()}
                  </Box>
                )}

                {/* Type non prévisualisable */}
                {!isPreviewable(previewAttachment.contentType) && (
                  <Center h="300px">
                    <VStack spacing={4}>
                      <FiPaperclip size={48} color="gray" />
                      <Text color="gray.500">Aperçu non disponible pour ce type de fichier</Text>
                      <Button
                        colorScheme="rbe"
                        leftIcon={<FiDownload />}
                        onClick={() => handleDownloadAttachment(previewAttachment)}
                        isDisabled={attachmentBusy}
                      >
                        Télécharger pour ouvrir
                      </Button>
                    </VStack>
                  </Center>
                )}
              </Box>
            ) : (
              <Center h="300px">
                <Text color="gray.500">Aucun contenu à afficher</Text>
              </Center>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>

      {/* Modal - Sélection de templates d'emails */}
      <Modal isOpen={isTemplatesOpen} onClose={onTemplatesClose} size="4xl">
        <ModalOverlay />
        <ModalContent maxH="80vh">
          <ModalHeader>
            <Flex justify="space-between" align="center">
              <HStack spacing={3}>
                <FiFileText size={24} />
                <VStack align="start" spacing={0}>
                  <Text>Templates d'emails</Text>
                  <Text fontSize="sm" fontWeight="normal" color="gray.500">
                    Sélectionnez un template pour le modifier et l'envoyer
                  </Text>
                </VStack>
              </HStack>
              {templatesLoading && <Spinner size="sm" />}
            </Flex>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody overflowY="auto">
            {templatesLoading ? (
              <Center py={10}>
                <VStack spacing={3}>
                  <Spinner size="xl" color="purple.500" />
                  <Text color="gray.500">Chargement des templates...</Text>
                </VStack>
              </Center>
            ) : emailTemplates.length === 0 ? (
              <Center py={10}>
                <VStack spacing={3}>
                  <FiFileText size={48} color="gray.400" />
                  <Text color="gray.500">Aucun template disponible</Text>
                  <Text fontSize="sm" color="gray.400">
                    Créez des templates depuis l'espace Administration
                  </Text>
                </VStack>
              </Center>
            ) : (
              <VStack spacing={4} align="stretch">
                {/* Filtre par catégorie */}
                <Flex gap={2} flexWrap="wrap">
                  <Button
                    size="sm"
                    variant={selectedTemplateFilter === 'ALL' ? 'solid' : 'outline'}
                    colorScheme="purple"
                    onClick={() => setSelectedTemplateFilter('ALL')}
                  >
                    Tous ({emailTemplates.length})
                  </Button>
                  {['WELCOME', 'TICKETS', 'EVENTS', 'FINANCE', 'MEMBERSHIP', 'VEHICLES', 'ADMIN', 'CUSTOM'].map(cat => {
                    const count = emailTemplates.filter(t => t.category === cat).length;
                    if (count === 0) return null;
                    return (
                      <Button
                        key={cat}
                        size="sm"
                        variant={selectedTemplateFilter === cat ? 'solid' : 'outline'}
                        colorScheme="purple"
                        onClick={() => setSelectedTemplateFilter(cat)}
                      >
                        {cat} ({count})
                      </Button>
                    );
                  })}
                </Flex>

                {/* Liste des templates */}
                <SimpleGrid columns={{ base: 1, md: 2 }} spacing={4}>
                  {emailTemplates
                    .filter(t => selectedTemplateFilter === 'ALL' || t.category === selectedTemplateFilter)
                    .map(template => (
                      <Card 
                        key={template.id} 
                        variant="outline" 
                        cursor="pointer"
                        _hover={{ borderColor: 'purple.500', shadow: 'md', transform: 'translateY(-2px)' }}
                        transition="all 0.2s"
                        onClick={() => applyTemplate(template)}
                      >
                        <CardBody>
                          <VStack align="start" spacing={3}>
                            <Flex justify="space-between" w="100%" align="start">
                              <VStack align="start" spacing={1} flex={1}>
                                <Text fontWeight="600" fontSize="md">
                                  {template.name}
                                </Text>
                                {template.description && (
                                  <Text fontSize="sm" color="gray.600" noOfLines={2}>
                                    {template.description}
                                  </Text>
                                )}
                              </VStack>
                              <Badge colorScheme="purple" fontSize="xs">
                                {template.category}
                              </Badge>
                            </Flex>
                            
                            <Divider />
                            
                            <VStack align="start" spacing={1} w="100%">
                              <Text fontSize="xs" fontWeight="600" color="gray.500">
                                Objet :
                              </Text>
                              <Text fontSize="sm" noOfLines={1} color="gray.700" fontWeight="500">
                                {template.subject || '(Aucun objet)'}
                              </Text>
                            </VStack>

                            {/* Aperçu HTML rendu */}
                            <VStack align="start" spacing={1} w="100%">
                              <Text fontSize="xs" fontWeight="600" color="gray.500">
                                Aperçu du rendu :
                              </Text>
                              <Box
                                w="100%"
                                maxH="120px"
                                overflowY="auto"
                                p={2}
                                bg="gray.50"
                                borderRadius="md"
                                border="1px solid"
                                borderColor="gray.200"
                                fontSize="xs"
                                dangerouslySetInnerHTML={{ __html: template.body || '<p style="color: gray;">Corps vide</p>' }}
                                sx={{
                                  '& h1, & h2, & h3': { fontSize: '0.9em', fontWeight: 'bold', marginBottom: '0.3em' },
                                  '& p': { marginBottom: '0.5em', fontSize: '0.85em' },
                                  '& ul, & ol': { marginLeft: '1em', marginBottom: '0.5em', fontSize: '0.85em' },
                                  '& img': { maxWidth: '100%', height: 'auto' },
                                  '& a': { color: 'blue.500' }
                                }}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </VStack>

                            <HStack w="100%" spacing={2}>
                              <Button
                                size="sm"
                                colorScheme="blue"
                                variant="ghost"
                                flex={1}
                                leftIcon={<FiEye />}
                                onClick={(e) => previewTemplate(template, e)}
                              >
                                Aperçu complet
                              </Button>
                              <Button
                                size="sm"
                                colorScheme="purple"
                                variant="solid"
                                flex={1}
                                leftIcon={<FiEdit />}
                              >
                                Utiliser
                              </Button>
                            </HStack>
                          </VStack>
                        </CardBody>
                      </Card>
                    ))}
                </SimpleGrid>
              </VStack>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" onClick={onTemplatesClose}>
              Fermer
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Modal - Prévisualisation détaillée d'un template */}
      <Modal isOpen={isTemplatePreviewOpen} onClose={onTemplatePreviewClose} size="6xl">
        <ModalOverlay />
        <ModalContent maxH="90vh">
          <ModalHeader>
            <Flex justify="space-between" align="center">
              <HStack spacing={3}>
                <FiEye size={24} />
                <VStack align="start" spacing={0}>
                  <Text>{previewingTemplate?.name || 'Template'}</Text>
                  <Text fontSize="sm" fontWeight="normal" color="gray.500">
                    Aperçu du rendu final - Cliquez sur "Utiliser" pour l'éditer
                  </Text>
                </VStack>
              </HStack>
              <Badge colorScheme="purple" fontSize="sm">
                {previewingTemplate?.category}
              </Badge>
            </Flex>
          </ModalHeader>
          <ModalCloseButton />
          <ModalBody overflowY="auto">
            {previewingTemplate && (
              <VStack spacing={4} align="stretch">
                {/* Métadonnées du template */}
                <Card variant="outline" bg="purple.50">
                  <CardBody>
                    <VStack align="start" spacing={2}>
                      <HStack spacing={4} w="100%">
                        <VStack align="start" spacing={1} flex={1}>
                          <Text fontSize="xs" fontWeight="600" color="gray.600">
                            📧 Objet de l'email
                          </Text>
                          <Text fontSize="md" fontWeight="600">
                            {previewingTemplate.subject || '(Aucun objet)'}
                          </Text>
                        </VStack>
                        {previewingTemplate.description && (
                          <VStack align="start" spacing={1} flex={1}>
                            <Text fontSize="xs" fontWeight="600" color="gray.600">
                              📝 Description
                            </Text>
                            <Text fontSize="sm" color="gray.700">
                              {previewingTemplate.description}
                            </Text>
                          </VStack>
                        )}
                      </HStack>
                    </VStack>
                  </CardBody>
                </Card>

                {/* Rendu HTML complet */}
                <Card variant="outline">
                  <CardHeader>
                    <HStack>
                      <Text fontSize="sm" fontWeight="600">
                        👁️ Aperçu du rendu HTML
                      </Text>
                      <Badge colorScheme="green" fontSize="xs">RENDU FINAL</Badge>
                    </HStack>
                  </CardHeader>
                  <CardBody>
                    <Box
                      p={6}
                      bg="white"
                      border="2px solid"
                      borderColor="gray.200"
                      borderRadius="lg"
                      minH="400px"
                      maxH="60vh"
                      overflowY="auto"
                      dangerouslySetInnerHTML={{ __html: previewingTemplate.body || '<p style="color: gray;">Corps vide</p>' }}
                      sx={{
                        '& h1': { fontSize: '2em', fontWeight: 'bold', marginBottom: '0.5em', color: '#2D3748' },
                        '& h2': { fontSize: '1.5em', fontWeight: 'bold', marginBottom: '0.5em', color: '#2D3748' },
                        '& h3': { fontSize: '1.2em', fontWeight: 'bold', marginBottom: '0.5em', color: '#2D3748' },
                        '& p': { marginBottom: '1em', lineHeight: '1.6', color: '#4A5568' },
                        '& ul, & ol': { marginLeft: '1.5em', marginBottom: '1em', lineHeight: '1.6' },
                        '& li': { marginBottom: '0.5em' },
                        '& strong, & b': { fontWeight: 'bold', color: '#1A202C' },
                        '& em, & i': { fontStyle: 'italic' },
                        '& code': { 
                          bg: '#EDF2F7', 
                          px: 2, 
                          py: 1, 
                          borderRadius: 'sm',
                          fontFamily: 'monospace',
                          fontSize: '0.9em'
                        },
                        '& img': { maxWidth: '100%', height: 'auto', borderRadius: 'md', marginBottom: '1em' },
                        '& a': { color: '#3182CE', textDecoration: 'underline' },
                        '& blockquote': {
                          borderLeft: '4px solid #CBD5E0',
                          paddingLeft: '1em',
                          marginLeft: 0,
                          marginBottom: '1em',
                          color: '#718096',
                          fontStyle: 'italic'
                        },
                        '& table': {
                          width: '100%',
                          borderCollapse: 'collapse',
                          marginBottom: '1em'
                        },
                        '& th, & td': {
                          border: '1px solid #E2E8F0',
                          padding: '0.5em',
                          textAlign: 'left'
                        },
                        '& th': {
                          backgroundColor: '#EDF2F7',
                          fontWeight: 'bold'
                        }
                      }}
                    />
                  </CardBody>
                </Card>

                {/* Instructions */}
                <Card variant="outline" bg="blue.50">
                  <CardBody>
                    <HStack spacing={2}>
                      <Text fontSize="sm">
                        💡 <strong>Astuce :</strong> Cliquez sur "Utiliser ce template" pour l'importer dans l'éditeur 
                        et modifier son contenu selon vos besoins.
                      </Text>
                    </HStack>
                  </CardBody>
                </Card>
              </VStack>
            )}
          </ModalBody>
          <ModalFooter borderTop="1px solid" borderColor="gray.200">
            <HStack spacing={3}>
              <Button variant="ghost" onClick={onTemplatePreviewClose}>
                Fermer
              </Button>
              <Button 
                colorScheme="purple"
                leftIcon={<FiEdit />}
                onClick={() => {
                  applyTemplate(previewingTemplate);
                  onTemplatePreviewClose();
                }}
              >
                Utiliser ce template
              </Button>
            </HStack>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* ImageCropper pour photo de profil */}
      <ImageCropper
        isOpen={isProfilePhotoCropOpen}
        onClose={onProfilePhotoCropClose}
        onImageCropped={(base64Image) => {
          setProfilePhoto(base64Image);
          localStorage.setItem('mail_profilePhoto', base64Image);
          toast({
            title: "Photo de profil enregistrée",
            description: "Elle sera visible par vos destinataires",
            status: "success",
            duration: 3000
          });
        }}
        title="Photo de profil"
        aspectRatio={1}
        maxWidth={200}
        maxHeight={200}
        outputFormat="jpeg"
        quality={0.9}
      />


      {/* Éditeur de template HTML avec interface graphique */}
      <TemplateEditor
        isOpen={isTemplateEditorOpen}
        onClose={onTemplateEditorClose}
        templateHtml={composeBody}
        onSave={(editedHtml) => {
          setComposeBody(editedHtml);
          toast({
            title: "Template personnalisé",
            description: "Vos modifications ont été appliquées",
            status: "success",
            duration: 3000
          });
        }}
      />

    </Box>
  );
}
