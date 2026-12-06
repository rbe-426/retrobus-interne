import React from 'react';
import {
  Box,
  VStack,
  HStack,
  Drawer,
  DrawerOverlay,
  DrawerContent,
  DrawerCloseButton,
  IconButton,
  useColorModeValue,
  Portal
} from '@chakra-ui/react';
import { FiChevronRight, FiChevronLeft, FiMenu } from 'react-icons/fi';
import { useSidebar } from '../context/SidebarContext';

/**
 * SidebarLayout - Composant réutilisable pour les pages avec sidebar
 * 
 * Sur Desktop : Sidebar fixe à gauche, toujours visible
 * Sur Mobile : Sidebar en Drawer (overlay), avec bouton hamburger
 * 
 * @param {React.ReactNode} sidebar - Contenu de la sidebar
 * @param {React.ReactNode} children - Contenu principal de la page
 * @param {string} sidebarWidth - Largeur de la sidebar (défaut: 280px)
 * @param {boolean} showToggleButton - Afficher le bouton hamburger (défaut: true)
 */
export default function SidebarLayout({ 
  sidebar, 
  children, 
  sidebarWidth = '280px',
  showToggleButton = true 
}) {
  const { isOpen, isMobile, toggle, close } = useSidebar();
  
  // Apparence « 920 Le Bot ! » : barre latérale sombre, contenu sur fond gris clair.
  // Les barres latérales des pages sont écrites pour fond clair : on les inverse (teintes conservées)
  // plutôt que de rhabiller chaque bouton ; les images sont remises à l'endroit.
  const sidebarBg = '#E8E6DC';
  const contentBg = useColorModeValue('gray.50', 'gray.800');
  const darkSidebar = (content) => (
    <Box
      minH="100%"
      bg={sidebarBg}
      sx={{ filter: 'invert(1) hue-rotate(180deg)', '& img, & video': { filter: 'invert(1) hue-rotate(180deg)' } }}
    >
      {content}
    </Box>
  );
  
  // Sur mobile : Drawer overlay
  if (isMobile) {
    return (
      <Box position="relative" w="100%" h="calc(100vh - 60px)">
        {/* Bouton hamburger flottant en haut à gauche */}
        {showToggleButton && (
          <IconButton
            data-no-full-width
            icon={<FiMenu />}
            onClick={toggle}
            position="fixed"
            top="72px"
            left={4}
            size="lg"
            variant="solid"
            colorScheme="rbe"
            borderRadius="md"
            boxShadow="lg"
            zIndex={1201}
            aria-label="Ouvrir le menu"
          />
        )}
        
        {/* Contenu principal */}
        <Box 
          w="100%" 
          h="100%" 
          overflowY="auto"
          bg={contentBg}
          p={4}
          pt={16}
        >
          {children}
        </Box>
        
        {/* Sidebar en Drawer */}
        <Drawer
          isOpen={isOpen}
          placement="left"
          onClose={close}
          size="xs"
        >
          <DrawerOverlay />
          <DrawerContent bg="gray.900">
            <Box h="100%" overflowY="auto">
              {darkSidebar(sidebar)}
            </Box>
            <DrawerCloseButton color="white" zIndex={2} />
          </DrawerContent>
        </Drawer>
      </Box>
    );
  }
  
  // Sur desktop : Layout classique avec sidebar fixe
  return (
    <HStack align="stretch" spacing={0} h="calc(100vh - 80px)" w="100%">
      {/* Bouton toggle desktop sur le bord de la sidebar */}
      {showToggleButton && (
        <IconButton
          icon={isOpen ? <FiChevronLeft /> : <FiChevronRight />}
          onClick={toggle}
          position="fixed"
          top="120px"
          left={isOpen ? sidebarWidth : "0px"}
          transform="translateX(-50%)"
          size="sm"
          colorScheme="rbe"
          borderRadius="full"
          boxShadow="md"
          zIndex={1000}
          aria-label={isOpen ? "Fermer le menu" : "Ouvrir le menu"}
          transition="left 0.3s ease, transform 0.3s ease"
        />
      )}
      
      {/* Sidebar */}
      <Box
        w={isOpen ? sidebarWidth : "0px"}
        h="100%"
        bg="gray.900"
        overflowX="hidden"
        transition="width 0.3s ease"
        position="relative"
      >
        {isOpen && darkSidebar(sidebar)}
      </Box>
      
      {/* Contenu principal */}
      <Box 
        flex={1} 
        h="100%" 
        overflowY="auto"
        bg={contentBg}
        transition="margin-left 0.3s ease"
      >
        {children}
      </Box>
    </HStack>
  );
}
