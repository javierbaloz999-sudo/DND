import { ItemRpgIcon } from '../../utils/itemIcons.jsx';

/**
 * Stylized BG3-inspired multi-tone SVG emblems (100% original vector art, zero copyright issues)
 * with warm metallic/elemental gradients for the VTT Hotbar.
 */
export default function Bg3HotbarIcon({ kind, subkind = '', item = null, damageType = '', spellName = '' }) {
  // For backpack items / potions / weapons that have rich RPG art or item icons, reuse ItemRpgIcon!
  if (item && (item.cardImage || item.imageUrl || kind === 'item' || kind === 'potion')) {
    return (
      <ItemRpgIcon
        item={item}
        size={26}
        className="w-[26px] h-[26px] object-cover rounded"
      />
    );
  }

  const norm = `${damageType} ${spellName} ${subkind}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // Melee / Ranged Weapons
  if (kind === 'weapon') {
    if (subkind === 'ranged' || /arco|bow|ballesta|crossbow|honda/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
          <defs>
            <linearGradient id="bg3-bow" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <path d="M10 6 C22 10 22 26 10 30" fill="none" stroke="url(#bg3-bow)" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="10" y1="6.5" x2="10" y2="29.5" stroke="#e5e7eb" strokeWidth="1.2" opacity="0.85" />
          <line x1="6" y1="18" x2="29" y2="18" stroke="#f8fafc" strokeWidth="2.2" strokeLinecap="round" />
          <polygon points="31,18 24,14 25.5,18 24,22" fill="#fde047" />
        </svg>
      );
    }
    if (/hacha|axe/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
          <defs>
            <linearGradient id="bg3-axe" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="55%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <line x1="8" y1="29" x2="26" y2="9" stroke="#b45309" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M19 8 C26 7 30 12 28 19 C24 18 21 15 19 8 Z" fill="url(#bg3-axe)" stroke="#fde68a" strokeWidth="1" />
          <path d="M16 11 C12 10 10 13 11 17 C14 16 16 14 16 11 Z" fill="url(#bg3-axe)" stroke="#cbd5e1" strokeWidth="0.9" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]">
        <defs>
          <linearGradient id="bg3-blade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="50%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <path d="M29 7 L13 23 L10 20 L26 4 L30 4 Z" fill="url(#bg3-blade)" stroke="#fef08a" strokeWidth="0.8" />
        <line x1="9" y1="18" x2="18" y2="27" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
        <line x1="6" y1="30" x2="13" y2="23" stroke="#92400e" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="6" cy="30" r="2.2" fill="#facc15" />
      </svg>
    );
  }

  // Spells (elemental / school stylized emblems)
  if (kind === 'spell') {
    if (/curar|sanar|heal|palabra|restaur/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(74,222,128,0.6)]">
          <defs>
            <radialGradient id="bg3-heal" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="65%" stopColor="#22c55e" />
              <stop offset="100%" stopColor="#14532d" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="18" r="13" fill="url(#bg3-heal)" opacity="0.35" />
          <path d="M15 8 H21 V15 H28 V21 H21 V28 H15 V21 H8 V15 H15 Z" fill="#4ade80" stroke="#fef9c3" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    }
    if (/fuego|fire|llama|abras|bola de fuego/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(249,115,22,0.7)]">
          <defs>
            <linearGradient id="bg3-fire" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#dc2626" />
              <stop offset="55%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#fef08a" />
            </linearGradient>
          </defs>
          <path d="M18 4 C23 11 28 14 27 22 C26 28 22 32 18 32 C12 32 9 27 10 21 C10 17 13 14 14 11 C15 14 17 14 17 11 C17 8 17 6 18 4 Z" fill="url(#bg3-fire)" stroke="#fef08a" strokeWidth="1.1" />
          <path d="M18 17 C20 20 22 22 21 26 C20 28 16 28 15 26 C14 23 16 20 18 17 Z" fill="#fef9c3" />
        </svg>
      );
    }
    if (/frio|cold|hielo|escarcha|congel/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(56,189,248,0.7)]">
          <g stroke="#7dd3fc" strokeWidth="2.4" strokeLinecap="round">
            <line x1="18" y1="5" x2="18" y2="31" />
            <line x1="6.5" y1="11.5" x2="29.5" y2="24.5" />
            <line x1="29.5" y1="11.5" x2="6.5" y2="24.5" />
          </g>
          <circle cx="18" cy="18" r="4.5" fill="#e0f2fe" stroke="#0284c7" strokeWidth="1.4" />
        </svg>
      );
    }
    if (/relamp|rayo|trueno|lightn|thunder/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(96,165,250,0.75)]">
          <polygon points="21,4 10,19 17,19 14,32 26,16 19,16" fill="#fef08a" stroke="#38bdf8" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    }
    if (/escudo|shield|armadura|protec|bendic/.test(norm)) {
      return (
        <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(56,189,248,0.65)]">
          <path d="M18 5 L29 9 V18 C29 25 24 29 18 32 C12 29 7 25 7 18 V9 Z" fill="#0284c7" fillOpacity="0.65" stroke="#7dd3fc" strokeWidth="2" />
          <path d="M18 10 V27 M12 16 H24" stroke="#e0f2fe" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    }
    // Arcane / Force / Default Spell orb
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(192,132,252,0.7)]">
        <defs>
          <radialGradient id="bg3-arc" cx="40%" cy="35%" r="60%">
            <stop offset="0%" stopColor="#f5d0fe" />
            <stop offset="55%" stopColor="#a855f7" />
            <stop offset="100%" stopColor="#4c1d95" />
          </radialGradient>
        </defs>
        <circle cx="18" cy="18" r="11" fill="url(#bg3-arc)" stroke="#e9d5ff" strokeWidth="1.5" />
        <path d="M18 4 L20 12 L28 18 L20 20 L18 32 L16 20 L8 18 L16 12 Z" fill="#fef9c3" opacity="0.85" />
      </svg>
    );
  }

  // Tactical BG3 Actions
  if (subkind === 'shove') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(251,146,60,0.6)]">
        <path d="M7 22 C12 22 15 18 19 14 L26 14" fill="none" stroke="#fb923c" strokeWidth="3.2" strokeLinecap="round" />
        <polygon points="30,14 23,9 24.5,14 23,19" fill="#fed7aa" />
        <path d="M12 27 Q18 22 24 27" fill="none" stroke="#f97316" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="3 3" />
      </svg>
    );
  }
  if (subkind === 'jump') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(56,189,248,0.65)]">
        <path d="M6 26 Q18 4 28 22" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" />
        <polygon points="30,25 23,21 27.5,20 29,16" fill="#bae6fd" />
        <circle cx="6" cy="26" r="2.5" fill="#7dd3fc" />
      </svg>
    );
  }
  if (subkind === 'help') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(74,222,128,0.65)]">
        <circle cx="18" cy="18" r="12" fill="#14532d" stroke="#4ade80" strokeWidth="2" />
        <path d="M15.5 11 H20.5 V15.5 H25 V20.5 H20.5 V25 H15.5 V20.5 H11 V15.5 H15.5 Z" fill="#bbf7d0" />
      </svg>
    );
  }
  if (subkind === 'dash') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(56,189,248,0.6)]">
        <path d="M7 13 H19 M5 19 H23 M9 25 H18" stroke="#7dd3fc" strokeWidth="2.4" strokeLinecap="round" />
        <polygon points="31,19 21,12 23.5,19 21,26" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1" />
      </svg>
    );
  }
  if (subkind === 'disengage') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(167,139,250,0.6)]">
        <path d="M27 12 C18 10 12 14 9 20 C13 18 19 18 25 22" fill="none" stroke="#c4b5fd" strokeWidth="2.8" strokeLinecap="round" />
        <polygon points="7,23 14,22 10,19 9,15" fill="#a78bfa" />
      </svg>
    );
  }
  if (subkind === 'hide') {
    return (
      <svg viewBox="0 0 36 36" className="w-7 h-7 drop-shadow-[0_2px_5px_rgba(148,163,184,0.65)]">
        <path d="M5 18 Q18 7 31 18 Q18 29 5 18 Z" fill="#1e293b" stroke="#94a3b8" strokeWidth="2" />
        <circle cx="18" cy="18" r="4.5" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.2" />
        <line x1="8" y1="28" x2="28" y2="8" stroke="#f87171" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }

  return <i className="ph-bold ph-star text-base text-[#f5d07a]"></i>;
}
