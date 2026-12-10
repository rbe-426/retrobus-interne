import { Badge } from '@chakra-ui/react';
import { FiUsers } from 'react-icons/fi';
import MyRBELayout from './Layout/MyRBELayout';

export default function AgLayout({ title = 'Assemblée générale', subtitle = 'URBEX', groups, active, onSelect, badge, children }) {
  return (
    <MyRBELayout
      title={title}
      subtitle={subtitle}
      icon={FiUsers}
      groups={groups}
      active={active}
      onSelect={onSelect}
      headerActions={badge ? <Badge colorScheme="gray" variant="subtle">{badge}</Badge> : undefined}
    >
      {children}
    </MyRBELayout>
  );
}
