import MyRBELayout from '../components/Layout/MyRBELayout';
import React from 'react';
import { VStack, HStack, SimpleGrid, Text, Card, CardBody, Icon, useColorModeValue } from '@chakra-ui/react';

import { FiArchive, FiBook, FiFolder, FiLayout } from 'react-icons/fi';



export default function TrilogyRBERessourcery() {
  const cardBg = useColorModeValue('white', 'gray.800');
  

  

  return (
    <MyRBELayout
      title="Trilogy RBE" subtitle="Layouts & composants" icon={FiLayout}
      groups={[{ label: 'Référentiel', items: [
        { id: 'interne', label: 'Trilogy Interne', to: '/accueil/myrbe/trilogy-rbe' },
        { id: 'externe', label: 'Trilogy Externe', to: '/dashboard/trilogy-rbe/externe' },
        { id: 'resources', label: 'Trilogy Ressourcery', to: '/dashboard/trilogy-rbe/ressourcery' },
      ] }]}
      active="resources" headerSubtitle="Supports, assets et références Trilogy"
    >
          <VStack spacing={6} align="stretch">
            <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
              <Card bg={cardBg} borderWidth="1px" borderColor="gray.200">
                <CardBody>
                  <HStack mb={2}>
                    <Icon as={FiFolder} color="blue.500" />
                    <Text fontWeight="bold">Assets</Text>
                  </HStack>
                  <Text fontSize="sm" color="gray.600">Logos, images, icônes et variantes à référencer.</Text>
                </CardBody>
              </Card>
              <Card bg={cardBg} borderWidth="1px" borderColor="gray.200">
                <CardBody>
                  <HStack mb={2}>
                    <Icon as={FiBook} color="green.500" />
                    <Text fontWeight="bold">Guides</Text>
                  </HStack>
                  <Text fontSize="sm" color="gray.600">Règles éditoriales, typographies, usages et notes de référence.</Text>
                </CardBody>
              </Card>
              <Card bg={cardBg} borderWidth="1px" borderColor="gray.200">
                <CardBody>
                  <HStack mb={2}>
                    <Icon as={FiArchive} color="rbe.500" />
                    <Text fontWeight="bold">Archives</Text>
                  </HStack>
                  <Text fontSize="sm" color="gray.600">Anciennes versions, inspirations et ressources historiques.</Text>
                </CardBody>
              </Card>
            </SimpleGrid>
          </VStack>
        </MyRBELayout>
  );
}