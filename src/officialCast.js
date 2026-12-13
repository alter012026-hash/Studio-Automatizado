const stickman = {
  officialId: 'stickman',
  name: 'Stickman',
  role: 'Protagonista da história',
  personality: {
    trait: 'Protagonista',
    behavior: 'Mantém a aparência e as roupas entre as cenas para dar continuidade à narrativa.',
    delivery: 'A atuação acompanha o tom e o ritmo da narração.',
    line: 'A história começa agora.'
  },
  frames: []
};

export function officialCast() {
  return [{ ...stickman, personality: { ...stickman.personality }, frames: [] }];
}

export function officialIndex(person) {
  return person?.officialId === stickman.officialId ||
    String(person?.name || '').trim().toLowerCase() === 'stickman' ? 0 : -1;
}

export function officialPersonality(person) {
  return officialIndex(person) < 0 ? null : { ...stickman.personality };
}

export function isOfficialAsset() {
  return false;
}

export function officialProfile(person) {
  if (officialIndex(person) < 0) return null;
  return {
    voicePitch: 0,
    voiceTone: 'natural',
    voiceEnergy: 55,
    rate: 100,
    gesture: 'auto',
    mood: 'calm',
    expression: 'auto',
    puppet: 'stick',
    blink: true
  };
}
