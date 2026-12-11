import { Box, HStack, Text, Slider, SliderTrack, SliderFilledTrack, SliderThumb, SliderMark } from '@chakra-ui/react';

export default function FuelGauge({ value, onChange, isDisabled = false }) {
  return (
    <Box w="full" maxW="360px" px={3} pb={5}>
      <HStack justify="space-between" mb={1}>
        <Text fontSize="sm">Niveau de gasoil</Text>
        <Text fontSize="sm" fontWeight="bold">{value == null ? 'Non renseigné' : `${value} %`}</Text>
      </HStack>
      <Slider
        aria-label="Niveau de gasoil"
        value={value ?? 0}
        onChange={onChange}
        onChangeEnd={onChange}
        min={0}
        max={100}
        step={1}
        isDisabled={isDisabled}
        colorScheme={value != null && value < 25 ? 'orange' : 'rbe'}
      >
        {[['0', 0], ['1/4', 25], ['1/2', 50], ['3/4', 75], ['1', 100]].map(([label, percent]) => (
          <SliderMark key={percent} value={percent} mt={3} transform="translateX(-50%)" fontSize="xs">
            {label}
          </SliderMark>
        ))}
        <SliderTrack><SliderFilledTrack /></SliderTrack>
        <SliderThumb />
      </Slider>
    </Box>
  );
}
