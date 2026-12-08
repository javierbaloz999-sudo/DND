import {
  GiBattleAxe,
  GiBo,
  GiBolas,
  GiBowArrow,
  GiBroadsword,
  GiChakram,
  GiClawSlashes,
  GiCrossbow,
  GiCrossedSwords,
  GiDart,
  GiFangs,
  GiFishingNet,
  GiFist,
  GiFlail,
  GiGlaive,
  GiGladius,
  GiHalberd,
  GiHammerDrop,
  GiHatchet,
  GiKatana,
  GiMaceHead,
  GiMusket,
  GiPistolGun,
  GiPlainDagger,
  GiPocketBow,
  GiScythe,
  GiShield,
  GiSickle,
  GiSling,
  GiSpearFeather,
  GiSpearHook,
  GiSpikedMace,
  GiStiletto,
  GiThrownSpear,
  GiTrident,
  GiTwoHandedSword,
  GiWarAxe,
  GiWarhammer,
  GiWarPick,
  GiWhip,
  GiWizardStaff,
  GiWoodClub,
} from 'react-icons/gi';

const normalize = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/**
 * Ordered matching rules (more specific patterns first so e.g. "gran hacha"
 * matches GiWarAxe before generic "hacha" matches GiBattleAxe).
 */
const WEAPON_ICON_RULES = [
  // Natural / unarmed attacks
  { re: /\b(mordisco|mordida|colmillo|bite|fangs?)\b/, Icon: GiFangs },
  { re: /\b(garra|garras|zarpa|zarpazo|claw|claws|talon)\b/, Icon: GiClawSlashes },
  { re: /\b(sin armas|puno|punetazo|golpe desarmado|unarmed|fist|slam|golpetazo)\b/, Icon: GiFist },

  // Axes
  { re: /\b(gran hacha|greataxe|double axe|hacha doble|hacha a dos manos)\b/, Icon: GiWarAxe },
  { re: /\b(hacha de mano|handaxe|hand axe|hachuela|tomahawk)\b/, Icon: GiHatchet },
  { re: /\b(hacha|battleaxe|axe)\b/, Icon: GiBattleAxe },

  // Swords & blades
  { re: /\b(espadon|mandoble|claymore|greatsword|great sword)\b/, Icon: GiTwoHandedSword },
  { re: /\b(espada corta|shortsword|short sword|gladius)\b/, Icon: GiGladius },
  { re: /\b(cimitarra|scimitar|sable|saber|katana|khopesh|shashka|shotel|alfanje)\b/, Icon: GiKatana },
  { re: /\b(estoque|rapina|rapier|florete|dueling blade|estilete)\b/, Icon: GiStiletto },
  { re: /\b(espada|longsword|sword|hoja|blade)\b/, Icon: GiBroadsword },
  { re: /\b(daga|punal|cuchillo|dagger|knife|dirk|stiletto|kunai)\b/, Icon: GiPlainDagger },

  // Sickles & scythes
  { re: /\b(guadana|scythe)\b/, Icon: GiScythe },
  { re: /\b(hoz|sickle)\b/, Icon: GiSickle },

  // Polearms & spears
  { re: /\b(alabarda|halberd|axespear)\b/, Icon: GiHalberd },
  { re: /\b(guja|glaive|naginata)\b/, Icon: GiGlaive },
  { re: /\b(tridente|trident)\b/, Icon: GiTrident },
  { re: /\b(jabalina|javelin)\b/, Icon: GiThrownSpear },
  { re: /\b(gancho|hook)\b/, Icon: GiSpearHook },
  { re: /\b(lanza|pica|spear|pike|lance)\b/, Icon: GiSpearFeather },

  // Blunt & hammers
  { re: /\b(gran mazo|maul|mazo pesado)\b/, Icon: GiHammerDrop },
  { re: /\b(martillo|warhammer|hammer)\b/, Icon: GiWarhammer },
  { re: /\b(lucero del alba|maza estrella|morningstar)\b/, Icon: GiSpikedMace },
  { re: /\b(mayal|mangual|flail)\b/, Icon: GiFlail },
  { re: /\b(maza|mazo|mace)\b/, Icon: GiMaceHead },
  { re: /\b(pico|pick|adze)\b/, Icon: GiWarPick },
  { re: /\b(garrote|clava|porra|club|greatclub)\b/, Icon: GiWoodClub },

  // Staves & wands
  { re: /\b(baculo|varita|wand|rod|cetro)\b/, Icon: GiWizardStaff },
  { re: /\b(baston|quarterstaff|staff|pole)\b/, Icon: GiBo },

  // Whips & special melee
  { re: /\b(latigo|azote|whip|scarf)\b/, Icon: GiWhip },
  { re: /\b(escudo|shield)\b/, Icon: GiShield },
  { re: /\b(chakram)\b/, Icon: GiChakram },
  { re: /\b(bolas|boleadoras)\b/, Icon: GiBolas },

  // Ranged & firearms
  { re: /\b(ballesta|crossbow)\b/, Icon: GiCrossbow },
  { re: /\b(arco corto|shortbow|short bow)\b/, Icon: GiPocketBow },
  { re: /\b(arco|longbow|bow)\b/, Icon: GiBowArrow },
  { re: /\b(honda|resortera|sling)\b/, Icon: GiSling },
  { re: /\b(dardo|cerbatana|aguja|dart|blowgun)\b/, Icon: GiDart },
  { re: /\b(red|net)\b/, Icon: GiFishingNet },
  { re: /\b(pistola|revolver|pistol)\b/, Icon: GiPistolGun },
  { re: /\b(mosquete|arcabuz|trabuco|escopeta|rifle|musket|arquebus|blunderbuss|trebuchet)\b/, Icon: GiMusket },
];

export function getWeaponIconComponent(name, category = 'melee') {
  const norm = normalize(name);
  if (norm) {
    for (const rule of WEAPON_ICON_RULES) {
      if (rule.re.test(norm)) return rule.Icon;
    }
  }
  return category === 'ranged' ? GiBowArrow : GiBroadsword;
}

export function WeaponsHeaderIcon({ className = 'w-4 h-4' }) {
  return <GiCrossedSwords className={className} aria-hidden="true" />;
}

export default function WeaponIcon({ name, category = 'melee', className = 'w-4 h-4' }) {
  const Icon = getWeaponIconComponent(name, category);
  return <Icon className={className} aria-hidden="true" />;
}
