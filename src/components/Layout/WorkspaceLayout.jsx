import { useState } from 'react';
import { Box, Text } from '@chakra-ui/react';
import MyRBELayout from './MyRBELayout';

export default function WorkspaceLayout({
  title,
  subtitle,
  sections = [],
  defaultSectionId,
  headerActions,
  footer,
  sidebarFooter,
  sidebarTitleIcon,
  sidebarTitle = 'Outils URBEX',
  sidebarSubtitle = "Outils d'administration",
  children,
}) {
  const [activeSection, setActiveSection] = useState(defaultSectionId || sections[0]?.id);
  const currentSection = sections.find((section) => section.id === activeSection) || sections[0];
  const groups = [...new Set(sections.map((section) => section.group || 'Rubriques'))].map((label) => ({
    label,
    items: sections.filter((section) => (section.group || 'Rubriques') === label),
  }));

  return (
    <MyRBELayout
      title={sidebarTitle}
      subtitle={sidebarSubtitle}
      icon={sidebarTitleIcon}
      groups={groups}
      active={currentSection?.id}
      onSelect={setActiveSection}
      headerTitle={currentSection?.label || title}
      headerSubtitle={currentSection?.description || subtitle}
      headerActions={headerActions}
      sidebarFooter={sidebarFooter}
    >
      {currentSection?.render ? currentSection.render() : children || <Text color="gray.500">Aucune section disponible.</Text>}
      {footer && <Box mt={10}>{footer}</Box>}
    </MyRBELayout>
  );
}
