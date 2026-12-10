import React, { useState, useMemo, useRef, useEffect } from "react";
import {
  Box, Button, VStack, Heading, Text, Icon, IconButton, Flex,
  useColorModeValue, useDisclosure, Divider,
  Drawer, DrawerOverlay, DrawerContent, DrawerCloseButton, DrawerHeader, DrawerBody,
} from "@chakra-ui/react";
import { FiMenu, FiChevronLeft, FiChevronRight } from "react-icons/fi";

const WorkspaceLayout = ({
  title,
  subtitle,
  sections = [],
  defaultSectionId,
  headerActions,
  footer,
  sidebarFooter,
  sidebarTitleIcon,
  sidebarTitle = "Outils URBEX",
  sidebarSubtitle = "Outils d'administration",
  versionLabel = "MyRBE Workspace"
}) => {
  const [activeSection, setActiveSection] = useState(defaultSectionId || sections[0]?.id);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const mobile = useDisclosure();
  const mainContentRef = useRef(null);
  const bgSidebar = useColorModeValue("gray.50", "gray.900");
  const bgMain = useColorModeValue("white", "gray.800");
  const borderColor = useColorModeValue("gray.200", "gray.700");
  const hoverBg = useColorModeValue("gray.100", "gray.700");
  const activeBg = useColorModeValue("blue.50", "blue.900");
  const activeBorder = useColorModeValue("blue.500", "blue.300");
  const headingColor = useColorModeValue("gray.800", "whiteAlpha.900");
  const subtitleColor = useColorModeValue("gray.500", "gray.400");

  const currentSection = useMemo(
    () => sections.find((section) => section.id === activeSection) || sections[0],
    [activeSection, sections]
  );
  const SectionRenderer = currentSection?.render;

  useEffect(() => {
    mainContentRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeSection]);

  const navigation = (
    <VStack as="nav" aria-label={sidebarTitle} align="stretch" spacing={1} px={3} py={4}>
      {sections.map((section) => {
        const isActive = section.id === currentSection?.id;
        return (
          <Button
            key={section.id}
            leftIcon={section.icon ? <Icon as={section.icon} flexShrink={0} /> : undefined}
            variant="ghost"
            justifyContent="flex-start"
            w="full"
            h="auto"
            minH="48px"
            whiteSpace="normal"
            textAlign="left"
            bg={isActive ? activeBg : "transparent"}
            borderLeft="3px solid"
            borderColor={isActive ? activeBorder : "transparent"}
            borderRadius={0}
            px={4}
            py={3}
            fontSize="sm"
            fontWeight={isActive ? "600" : "500"}
            color={isActive ? activeBorder : "inherit"}
            aria-current={isActive ? "page" : undefined}
            _hover={{ bg: hoverBg, borderLeftColor: activeBorder }}
            onClick={() => {
              setActiveSection(section.id);
              mobile.onClose();
            }}
          >
            <Box minW={0}>
              <Text>{section.label}</Text>
              {section.description && <Text fontSize="xs" color={subtitleColor}>{section.description}</Text>}
            </Box>
          </Button>
        );
      })}
    </VStack>
  );

  return (
    <Flex align="stretch" minW={0} bg={bgMain}>
      <Box
        as="aside"
        display={{ base: "none", lg: sidebarOpen ? "block" : "none" }}
        w="280px"
        flexShrink={0}
        bg={bgSidebar}
        borderRightWidth="1px"
        borderColor={borderColor}
      >
        <Box position="sticky" top="var(--urbex-header-height, 0px)" maxH="calc(100dvh - var(--urbex-header-height, 0px))" overflowY="auto">
          <Box p={6} borderBottomWidth="1px" borderColor={borderColor}>
            {sidebarTitleIcon && <Icon as={sidebarTitleIcon} color="blue.500" boxSize={6} mb={2} />}
            <Heading size="md" color={headingColor}>{sidebarTitle}</Heading>
            <Text fontSize="sm" color={subtitleColor}>{sidebarSubtitle}</Text>
            {versionLabel && <Text fontSize="xs" color={subtitleColor} mt={3}>{versionLabel}</Text>}
          </Box>
          {navigation}
          <Box p={4} borderTopWidth="1px" borderColor={borderColor} fontSize="xs" color={subtitleColor}>
            {sidebarFooter || "MyRBE"}
          </Box>
        </Box>
      </Box>

      <Drawer isOpen={mobile.isOpen} onClose={mobile.onClose} placement="left" size="sm">
        <DrawerOverlay />
        <DrawerContent bg={bgSidebar} maxW="min(90vw, 360px)">
          <DrawerCloseButton />
          <DrawerHeader pr={14}>{sidebarTitle}</DrawerHeader>
          <DrawerBody p={0}>{navigation}</DrawerBody>
        </DrawerContent>
      </Drawer>

      <Box flex={1} minW={0} ref={mainContentRef} p={{ base: 4, md: 6 }}>
        <Flex gap={3} mb={4} align="center">
          <Button display={{ base: "inline-flex", lg: "none" }} leftIcon={<FiMenu />} onClick={mobile.onOpen} aria-expanded={mobile.isOpen} variant="outline" colorScheme="blue">
            Rubriques
          </Button>
          <IconButton
            display={{ base: "none", lg: "inline-flex" }}
            icon={sidebarOpen ? <FiChevronLeft /> : <FiChevronRight />}
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? "Fermer le menu des rubriques" : "Ouvrir le menu des rubriques"}
            variant="outline"
            colorScheme="blue"
          />
          <Text minW={0} fontSize="sm" color={subtitleColor}>{currentSection?.label}</Text>
        </Flex>

        <Flex direction={{ base: "column", md: "row" }} align={{ base: "stretch", md: "center" }} justify="space-between" mb={6} gap={4}>
          <Box minW={0}>
            <Heading size={{ base: "md", md: "lg" }} color={headingColor}>{title}</Heading>
            {subtitle && <Text color={subtitleColor}>{subtitle}</Text>}
          </Box>
          {headerActions && <Flex gap={3} wrap="wrap">{headerActions}</Flex>}
        </Flex>
        <Divider mb={6} />
        <Box minW={0}>
          {SectionRenderer ? SectionRenderer() : <Text color={subtitleColor}>Aucune section disponible.</Text>}
        </Box>
        {footer && <Box mt={10}>{footer}</Box>}
      </Box>
    </Flex>
  );
};

export default WorkspaceLayout;
