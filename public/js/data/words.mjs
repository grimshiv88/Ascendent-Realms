// Small helpers for the words the game writes.
// "a" or "an" before a name, by how it sounds: an Ogre Lord, an Elf, a Goblin, a Unicorn, an hour.
export function aAn(word) {
  const w = String(word ?? '').trim().toLowerCase();
  const an = /^(hour|honest|honou?r|heir)/.test(w) || (/^[aeiou]/.test(w) && !/^(uni|use|usu|uti|eu|ewe|one|once)/.test(w));
  return `${an ? 'an' : 'a'} ${String(word ?? '').trim()}`;
}
