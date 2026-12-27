import {
  // Conditions (16)
  GiBlindfold,
  GiHearts,
  GiHearingDisabled,
  GiTerror,
  GiGrab,
  GiCancel,
  GiInvisible,
  GiFrozenBody,
  GiStoneBust,
  GiPoisonBottle,
  GiFalling,
  GiManacles,
  GiStarsStack,
  GiSleepy,
  GiSnail,
  GiBrain,
  GiSparkles,
  // Damage types (14)
  GiAcidBlob,
  GiWarhammer,
  GiSnowflake1,
  GiFlame,
  GiLaserBlast,
  GiLightningBranches,
  GiDeathSkull,
  GiBroadheadArrow,
  GiPoisonGas,
  GiPsychicWaves,
  GiSunbeams,
  GiSwordWound,
  GiSonicBoom,
  GiBrokenShield,
  // Map Pins (~43)
  GiWoodenDoor,
  GiStairs,
  GiLadder,
  GiTavernSign,
  GiShop,
  GiCastle,
  GiCaveEntrance,
  GiPineTree,
  GiStoneBridge,
  GiAnchor,
  GiCampingTent,
  GiDirectionSigns,
  GiCompass,
  GiMagicPortal,
  GiEntryDoor,
  GiExitDoor,
  GiChest,
  GiCoins,
  GiGems,
  GiKey,
  GiPadlock,
  GiHealthPotion,
  GiCrossedSwords,
  GiRoundShield,
  GiScrollUnfurled,
  GiMagnifyingGlass,
  GiWolfTrap,
  GiCampfire,
  GiSkullCrossedBones,
  GiPentacle,
  GiGears,
  GiTreasureMap,
  GiBookCover,
  GiMegaphone,
  GiChatBubble,
  GiAllSeeingEye,
  GiSoundWaves,
  GiEnvelope,
  GiQuillInk,
  GiPositionMarker,
  GiHelp,
  GiInfo,
} from 'react-icons/gi';

export const CONDITION_ICON_SPECS = {
  'Cegado':        { Icon: GiBlindfold,       color: '#94a3b8' },
  'Hechizado':     { Icon: GiHearts,          color: '#f472b6' },
  'Sordo':         { Icon: GiHearingDisabled, color: '#94a3b8' },
  'Asustado':      { Icon: GiTerror,          color: '#c084fc' },
  'Agarrado':      { Icon: GiGrab,            color: '#fb923c' },
  'Incapacitado':  { Icon: GiCancel,          color: '#f87171' },
  'Invisible':     { Icon: GiInvisible,       color: '#bae6fd' },
  'Paralizado':    { Icon: GiFrozenBody,      color: '#38bdf8' },
  'Petrificado':   { Icon: GiStoneBust,       color: '#a8a29e' },
  'Envenenado':    { Icon: GiPoisonBottle,    color: '#4ade80' },
  'Tumbado':       { Icon: GiFalling,         color: '#fbbf24' },
  'Apresado':      { Icon: GiManacles,        color: '#f97316' },
  'Aturdido':      { Icon: GiStarsStack,      color: '#fde047' },
  'Inconsciente':  { Icon: GiSleepy,          color: '#818cf8' },
  'Agotado':       { Icon: GiSnail,           color: '#d97706' },
  'Concentración': { Icon: GiBrain,           color: '#38bdf8' },
};

export function ConditionIcon({ condition, size = 12, className = '', useThemeColor = false }) {
  const spec = CONDITION_ICON_SPECS[condition] || { Icon: GiSparkles, color: '#fde68a' };
  const Icon = spec.Icon;
  return (
    <Icon
      aria-hidden="true"
      width={size}
      height={size}
      className={`inline-block flex-shrink-0 ${className}`}
      style={useThemeColor ? { color: spec.color } : undefined}
    />
  );
}

export const DAMAGE_TYPE_ICON_SPECS = {
  'Ácido':       GiAcidBlob,
  'Contundente': GiWarhammer,
  'Frío':        GiSnowflake1,
  'Fuego':       GiFlame,
  'Fuerza':      GiLaserBlast,
  'Relámpago':   GiLightningBranches,
  'Necrótico':   GiDeathSkull,
  'Perforante':  GiBroadheadArrow,
  'Veneno':      GiPoisonGas,
  'Psíquico':    GiPsychicWaves,
  'Radiante':    GiSunbeams,
  'Cortante':    GiSwordWound,
  'Trueno':      GiSonicBoom,
  'No mágico':   GiBrokenShield,
};

export function DamageTypeIcon({ type, size = 12, className = '', color = '' }) {
  const Icon = DAMAGE_TYPE_ICON_SPECS[type] || GiSparkles;
  return (
    <Icon
      aria-hidden="true"
      width={size}
      height={size}
      className={`inline-block flex-shrink-0 ${className}`}
      style={color ? { color } : undefined}
    />
  );
}

export const PIN_RPG_ICON_MAP = {
  // Portal / Escena
  'ph-door-open':        GiWoodenDoor,
  'ph-stairs':           GiStairs,
  'ph-ladder':           GiLadder,
  'ph-house-line':       GiTavernSign,
  'ph-storefront':       GiShop,
  'ph-castle-turret':    GiCastle,
  'ph-mountains':        GiCaveEntrance,
  'ph-tree':             GiPineTree,
  'ph-bridge':           GiStoneBridge,
  'ph-anchor':           GiAnchor,
  'ph-tent':             GiCampingTent,
  'ph-signpost':         GiDirectionSigns,
  'ph-compass':          GiCompass,
  'ph-spiral':           GiMagicPortal,
  'ph-arrow-square-in':  GiEntryDoor,
  'ph-arrow-square-out': GiExitDoor,
  // Objeto / Trampa
  'ph-package':          GiChest,
  'ph-coins':            GiCoins,
  'ph-diamond':          GiGems,
  'ph-key':              GiKey,
  'ph-lock-simple':      GiPadlock,
  'ph-flask':            GiHealthPotion,
  'ph-sword':            GiCrossedSwords,
  'ph-shield':           GiRoundShield,
  'ph-scroll':           GiScrollUnfurled,
  'ph-magnifying-glass': GiMagnifyingGlass,
  'ph-warning-octagon':  GiWolfTrap,
  'ph-flame':            GiCampfire,
  'ph-skull':            GiSkullCrossedBones,
  'ph-lightning':        GiPentacle,
  'ph-gear':             GiGears,
  'ph-gift':             GiTreasureMap,
  // Nota narrativa
  'ph-book-open-text':   GiBookCover,
  'ph-megaphone':        GiMegaphone,
  'ph-chat-circle-text': GiChatBubble,
  'ph-eye':              GiAllSeeingEye,
  'ph-ear':              GiSoundWaves,
  'ph-sparkle':          GiSparkles,
  'ph-envelope-simple':  GiEnvelope,
  'ph-feather':          GiQuillInk,
  'ph-map-pin':          GiPositionMarker,
  'ph-question':         GiHelp,
  'ph-info':             GiInfo,
};

export function PinRpgIcon({ icon, size = 14, className = '', style = undefined }) {
  const Icon = PIN_RPG_ICON_MAP[icon] || GiPositionMarker;
  return (
    <Icon
      aria-hidden="true"
      width={size}
      height={size}
      className={`inline-block flex-shrink-0 ${className}`}
      style={style}
    />
  );
}
