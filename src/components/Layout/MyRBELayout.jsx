import { useEffect, useRef } from 'react';
import {
  Box, Button, Drawer, DrawerBody, DrawerCloseButton, DrawerContent, DrawerOverlay,
  Flex, Heading, HStack, Icon, IconButton, Text, VStack, useDisclosure,
} from '@chakra-ui/react';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { FiArrowLeft, FiGrid, FiMenu } from 'react-icons/fi';

export default function MyRBELayout({
  title,
  subtitle,
  icon = FiGrid,
  groups = [],
  active,
  onSelect,
  headerTitle,
  headerSubtitle,
  headerActions,
  sidebarFooter,
  children,
}) {
  const mobile = useDisclosure();
  const menuButton = useRef(null);
  const { pathname } = useLocation();
  const { onClose } = mobile;
  const activeItem = groups.flatMap((group) => group.items).find((item) => item.id === active);

  useEffect(() => { onClose(); }, [pathname, onClose]);

  const navigation = (
    <VStack align="stretch" spacing={0} h="full" minH={0} color="white">
      <Box pl={5} pr={{ base: 14, lg: 5 }} py={5} borderBottomWidth="1px" borderColor="whiteAlpha.300">
        <HStack spacing={3}>
          <Flex w="36px" h="36px" flexShrink={0} align="center" justify="center" bg="rbe.500" borderRadius="md">
            <Icon as={icon} boxSize={5} />
          </Flex>
          <Box minW={0}>
            <Heading size="sm" color="white">{title}</Heading>
            {subtitle && <Text fontSize="xs" color="whiteAlpha.700">{subtitle}</Text>}
          </Box>
        </HStack>
      </Box>
      <VStack as="nav" aria-label={`Rubriques ${title}`} align="stretch" spacing={5} px={3} py={5} flex={1} minH={0} overflowY="auto">
        {groups.map((group) => (
          <Box key={group.label}>
            <Text px={3} mb={2} fontSize="xs" fontWeight="700" letterSpacing="0.08em" color="whiteAlpha.600" textTransform="uppercase">{group.label}</Text>
            <VStack align="stretch" spacing={1}>
              {group.items.map((item) => {
                const isActive = item.id === active;
                return (
                  <Button
                    key={item.id}
                    as={item.to ? RouterLink : undefined}
                    to={item.to}
                    variant="ghost"
                    justifyContent="flex-start"
                    h="auto"
                    minH="46px"
                    px={3}
                    py={2}
                    whiteSpace="normal"
                    color={isActive ? 'white' : 'whiteAlpha.800'}
                    bg={isActive ? 'rbe.500' : 'transparent'}
                    borderLeft="3px solid"
                    borderLeftColor={isActive ? 'white' : 'transparent'}
                    borderRadius="md"
                    aria-current={isActive ? 'page' : undefined}
                    _hover={{ bg: isActive ? 'rbe.600' : 'whiteAlpha.200', color: 'white' }}
                    onClick={() => {
                      if (!item.to) onSelect?.(item.id);
                      onClose();
                    }}
                  >
                    <HStack spacing={3} w="full" minW={0}>
                      {item.icon && <Icon as={item.icon} boxSize={4} flexShrink={0} />}
                      <Box textAlign="left" minW={0}>
                        <Text fontSize="sm" fontWeight={isActive ? '700' : '600'}>{item.label}</Text>
                        {item.description && <Text fontSize="xs" fontWeight="400" color={isActive ? 'whiteAlpha.800' : 'whiteAlpha.600'}>{item.description}</Text>}
                      </Box>
                    </HStack>
                  </Button>
                );
              })}
            </VStack>
          </Box>
        ))}
      </VStack>
      <Box px={5} py={4} borderTopWidth="1px" borderColor="whiteAlpha.300">
        {sidebarFooter}
        <Button as={RouterLink} to="/accueil/myrbe" variant="link" color="whiteAlpha.800" leftIcon={<FiArrowLeft />} fontSize="sm" minH="44px" onClick={onClose}>
          Retour à MyRBE
        </Button>
        <Text fontSize="xs" color="whiteAlpha.600">RétroBus Essonne</Text>
      </Box>
    </VStack>
  );

  return (
    <Flex className="myrbe-layout" minH="calc(100dvh - var(--urbex-header-height, 0px))" w="full" minW={0} bg="gray.50" color="gray.800" align="stretch">
      <Box as="aside" display={{ base: 'none', lg: 'block' }} w="280px" flexShrink={0} bg="gray.900">
        <Box position="sticky" top="var(--urbex-header-height, 0px)" h="calc(100dvh - var(--urbex-header-height, 0px))">{navigation}</Box>
      </Box>
      <Drawer isOpen={mobile.isOpen} placement="left" onClose={onClose} size="xs" finalFocusRef={menuButton}>
        <DrawerOverlay />
        <DrawerContent bg="gray.900" maxW="min(320px, 100vw)">
          <DrawerCloseButton color="white" />
          <DrawerBody p={0} overflow="hidden">{navigation}</DrawerBody>
        </DrawerContent>
      </Drawer>
      <Box flex={1} minW={0}>
        <Flex as="header" minH="72px" px={{ base: 4, md: 6 }} py={3} bg="white" borderBottomWidth="1px" borderColor="gray.200" align="center" justify="space-between" gap={4} wrap="wrap">
          <HStack minW={0} spacing={3} flex="1">
            <IconButton
              ref={menuButton}
              display={{ base: 'inline-flex', lg: 'none' }}
              icon={<FiMenu />}
              aria-label={`Ouvrir la navigation ${title}`}
              aria-expanded={mobile.isOpen}
              variant="outline"
              color="rbe.600"
              borderColor="rbe.300"
              flexShrink={0}
              onClick={mobile.onOpen}
            />
            <Box minW={0}>
              <Text fontSize="xs" fontWeight="700" color="rbe.600" textTransform="uppercase">{title}</Text>
              <Heading as="h1" size="md">{headerTitle || activeItem?.label || title}</Heading>
              {(headerSubtitle || activeItem?.description) && <Text fontSize="sm" color="gray.600">{headerSubtitle || activeItem.description}</Text>}
            </Box>
          </HStack>
          {headerActions && <Flex gap={3} wrap="wrap" align="center" minW={0}>{headerActions}</Flex>}
        </Flex>
        <Box p={{ base: 4, md: 6 }} maxW="1440px" minW={0}>{children}</Box>
      </Box>
    </Flex>
  );
}
