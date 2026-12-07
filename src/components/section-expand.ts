type SectionExpandListener = (open: boolean) => void;

const listeners = new Set<SectionExpandListener>();

export function subscribeSectionExpand(listener: SectionExpandListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function broadcastSectionExpand(open: boolean) {
  for (const listener of listeners) listener(open);
}
