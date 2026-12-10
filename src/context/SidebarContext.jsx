import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useBreakpointValue } from '@chakra-ui/react';
import { useLocation } from 'react-router-dom';

/**
 * Context pour gérer l'état de la sidebar globalement
 * Permet de contrôler l'ouverture/fermeture de la sidebar depuis n'importe quel composant
 */
const SidebarContext = createContext();

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within SidebarProvider');
  }
  return context;
};

export const SidebarProvider = ({ children }) => {
  const isMobile = useBreakpointValue({ base: true, lg: false }, { ssr: false });
  const { pathname } = useLocation();
  
  // Sur desktop/tablette, la sidebar est toujours ouverte par défaut
  // Sur mobile, elle est fermée par défaut
  const [isOpen, setIsOpen] = useState(!isMobile);
  useEffect(() => {
    setIsOpen(!isMobile);
  }, [isMobile]);
  useEffect(() => {
    if (isMobile) setIsOpen(false);
  }, [isMobile, pathname]);
  
  const toggle = useCallback(() => {
    setIsOpen(prev => !prev);
  }, []);
  
  const open = useCallback(() => {
    setIsOpen(true);
  }, []);
  
  const close = useCallback(() => {
    setIsOpen(false);
  }, []);
  
  // Fermer automatiquement sur mobile après navigation
  const closeOnMobile = useCallback(() => {
    if (isMobile) {
      setIsOpen(false);
    }
  }, [isMobile]);
  
  const value = {
    isOpen,
    isMobile,
    toggle,
    open,
    close,
    closeOnMobile
  };
  
  return (
    <SidebarContext.Provider value={value}>
      {children}
    </SidebarContext.Provider>
  );
};
