import { useEffect, useRef, useState } from 'react';
import {
  Box, Input, InputGroup, InputRightElement, IconButton, Spinner, Text, HStack, Badge, VStack,
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalBody, ModalFooter, ModalCloseButton,
  FormControl, FormLabel, FormHelperText, Button, useDisclosure, useToast
} from '@chakra-ui/react';
import { FiBookmark, FiTrash2 } from 'react-icons/fi';
import { searchPlaces, rememberPlace } from '../lib/routeCalc.js';
import { saveAddress, removeAddress, findBookEntry } from '../lib/addressBook.js';

/**
 * Champ d'adresse avec auto-complétion (carnet d'adresses, BAN, OpenStreetMap)
 * et enregistrement de l'adresse saisie dans le carnet.
 */
export default function AddressInput({ value, onChange, placeholder = 'Adresse', size = 'sm', ...rest }) {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [bookName, setBookName] = useState('');
  const [saveDraft, setSaveDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const nameInputRef = useRef(null);
  const timer = useRef(null);
  const requestId = useRef(0);
  const pickedRef = useRef(null);
  const save = useDisclosure();
  const toast = useToast();

  useEffect(() => () => clearTimeout(timer.current), []);

  const search = (text) => {
    clearTimeout(timer.current);
    const id = ++requestId.current;
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const results = await searchPlaces(text);
        if (id === requestId.current) setSuggestions(results);
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 350);
  };

  const handleChange = (text) => {
    pickedRef.current = null;
    onChange(text);
    setOpen(true);
    search(text);
  };

  const pick = (place) => {
    pickedRef.current = place;
    rememberPlace(place.label, place);
    onChange(place.label);
    setSuggestions([]);
    setOpen(false);
  };

  const handleRemove = async (event, place) => {
    event.stopPropagation();
    try {
      await removeAddress(place.id);
      search(value);
    } catch (e) {
      toast({ title: e.message, status: 'error', duration: 3000 });
    }
  };

  const handleSave = async () => {
    if (savingRef.current || !bookName.trim() || !saveDraft) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await saveAddress({ ...saveDraft, name: bookName.trim() });
      toast({ title: 'Adresse ajoutée au carnet partagé', status: 'success', duration: 2000 });
      setBookName('');
      save.onClose();
    } catch (e) {
      toast({ title: e.message, status: 'error', duration: 3000 });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const savedEntry = findBookEntry(value);
  const canSave = Boolean(String(value || '').trim()) && !savedEntry;
  const closeSave = () => { if (!savingRef.current) save.onClose(); };
  const openSave = () => {
    clearTimeout(timer.current);
    requestId.current += 1;
    setLoading(false);
    setOpen(false);
    const picked = pickedRef.current;
    setSaveDraft({ address: String(value).trim(), lat: picked?.lat, lng: picked?.lng });
    setBookName(picked?.name || '');
    save.onOpen();
  };

  return (
    <Box position="relative" flex="1" {...rest}>
      <HStack align="start" spacing={2} flexWrap={{ base: 'wrap', md: 'nowrap' }}>
      <InputGroup size={size} minW={0} flex="1" flexBasis={{ base: '100%', md: 'auto' }}>
        <Input
          value={value}
          placeholder={placeholder}
          autoComplete="off"
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => { setOpen(true); search(value); }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
        <InputRightElement width="auto" pr={1}>
          {loading && <Spinner size="xs" mr={1} />}
        </InputRightElement>
      </InputGroup>
      <Button size={size} variant="outline" colorScheme="rbe" leftIcon={<FiBookmark />}
        flexShrink={0} isDisabled={!canSave} onClick={openSave}
        aria-label={savedEntry ? 'Adresse déjà dans le carnet' : "Ajouter au carnet d'adresses"}>
        {savedEntry ? 'Dans le carnet' : 'Enregistrer ce lieu'}
      </Button>
      </HStack>

      <Modal isOpen={save.isOpen} onClose={closeSave} initialFocusRef={nameInputRef} size="lg" isCentered
        closeOnOverlayClick={!saving} closeOnEsc={!saving}>
        <ModalOverlay />
        <ModalContent mx={4}>
          <ModalHeader>Ajouter au carnet d’adresses</ModalHeader>
          <ModalCloseButton isDisabled={saving} />
          <Box as="form" onSubmit={event => { event.preventDefault(); handleSave(); }}>
            <ModalBody>
              <VStack align="stretch" spacing={5}>
                <Box bg="gray.50" borderWidth="1px" borderRadius="md" p={3}>
                  <Text fontSize="sm" fontWeight="bold" mb={1}>Adresse à enregistrer</Text>
                  <Text overflowWrap="anywhere">{saveDraft?.address}</Text>
                </Box>
                <FormControl isRequired>
                  <FormLabel>Nom du lieu</FormLabel>
                  <Input ref={nameInputRef} value={bookName} placeholder="Ex. : Dépôt de Saint-Germain"
                    isDisabled={saving} onChange={event => setBookName(event.target.value)} />
                  <FormHelperText>Ce nom permettra de retrouver le lieu dans le carnet partagé.</FormHelperText>
                </FormControl>
              </VStack>
            </ModalBody>
            <ModalFooter gap={3} flexWrap="wrap">
              <Button variant="ghost" onClick={closeSave} isDisabled={saving}>Annuler</Button>
              <Button type="submit" colorScheme="rbe" leftIcon={<FiBookmark />}
                isDisabled={!bookName.trim()} isLoading={saving} loadingText="Enregistrement…">
                Enregistrer dans le carnet
              </Button>
            </ModalFooter>
          </Box>
        </ModalContent>
      </Modal>

      {open && suggestions.length > 0 && (
        <Box
          position="absolute" top="100%" left={0} right={0} mt={1} zIndex={20}
          bg="white" borderWidth="1px" borderColor="gray.200" borderRadius="md" shadow="md"
          maxH="260px" overflowY="auto"
        >
          {suggestions.map((s, i) => (
            <HStack
              key={`${s.source}-${s.lat}-${s.lng}-${i}`} px={3} py={2} cursor="pointer" _hover={{ bg: 'blue.50' }}
              borderBottomWidth={i < suggestions.length - 1 ? '1px' : 0} borderColor="gray.100" align="start"
              onMouseDown={(e) => { e.preventDefault(); pick(s); }}
            >
              <Box flex="1" minW={0}>
                <Text fontSize="sm" fontWeight="medium" color="gray.800" noOfLines={1}>{s.name}</Text>
                {s.detail && s.detail !== s.name && <Text fontSize="xs" color="gray.600" noOfLines={1}>{s.detail}</Text>}
              </Box>
              {s.source === 'carnet' && <Badge colorScheme="purple">Carnet</Badge>}
              {s.source === 'carnet' && (
                <IconButton
                  size="xs" variant="ghost" colorScheme="red" icon={<FiTrash2 />} aria-label="Retirer du carnet"
                  onMouseDown={(e) => handleRemove(e, s)}
                />
              )}
            </HStack>
          ))}
        </Box>
      )}
    </Box>
  );
}
