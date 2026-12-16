import { Kbd, Stack, Text } from '@mantine/core';
import { GLOBAL_SHORTCUTS, type Shortcut } from '../lib/shortcuts';

/** Right-hand bar showing the keys that work on the current screen. */
export function ButtonBar({ shortcuts }: { shortcuts: Shortcut[] }) {
  return (
    <Stack
      gap={4}
      p="sm"
      w={170}
      style={{ borderLeft: '1px solid #d5d8e0', background: '#f1f2f6' }}
      aria-label="Shortcuts"
    >
      {[...shortcuts, ...GLOBAL_SHORTCUTS].map((s) => (
        <Text key={s.keys} size="xs">
          <Kbd size="xs">{s.keys}</Kbd> {s.label}
        </Text>
      ))}
    </Stack>
  );
}
