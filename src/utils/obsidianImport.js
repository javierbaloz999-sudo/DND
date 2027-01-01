import { generateId } from './index.jsx';
import { DEFAULT_HAGGLE_TIERS, normalizeHaggleTiers } from './haggleUtils.js';

export const OBSIDIAN_AI_PROMPT = `Genera archivos Markdown (.md) para mi bóveda de Obsidian de D&D 5.5 (2024), compatibles con el importador de mi Tablero de DM.

Reglas de formato:
1. Cada archivo lleva frontmatter YAML arriba con la propiedad "tipo": modulo, mapa, objeto, pista, peligro, personaje o bloque.
2. Usa wikilinks de Obsidian ([[Nombre de la Nota]]) para enlazar mapas, personajes, pistas, objetos, peligros, contenedores y salidas.
3. Plantillas por tipo:
   - tipo: mapa -> titulo, imagen ("Mapas/archivo.jpg"), recurrente (true/false), etiquetas.
   - tipo: objeto -> titulo, subtipo (gear|magic|consumable|treasure), categoria, precio, rareza, peso, contenedor (true/false), espacios_max, peso_max, arma_dano, arma_bono, arma_maestria.
   - tipo: pista -> titulo, subtipo (clue|document|place|faction), etiquetas. Cuerpo público y sección "## Notas Privadas DM".
   - tipo: peligro -> titulo, subtipo (trap_mech|trap_magic|environmental|puzzle), cd_deteccion, cd_desarme, dano_efecto.
   - tipo: personaje -> nombre, rol (neutral|enemy|boss), faccion, actitud (hostile|unfriendly|neutral|friendly|ally), ca, pv, vd, mercader (true/false), regateo_actitud, regateo_niveles ("12:5, 14:10, 20:20"), tienda (lista "Nombre | Precio | Categoría"). Secciones: "## Descripción", "## Diálogos clave", "## Secretos DM".
   - tipo: bloque -> sesion (número), sesion_titulo, orden, titulo, duracion, ambiente, mapas, personajes, pistas, objetos, peligros, contenedores (nombre, objeto_contenedor, espacios_max, peso_max, objetos), salidas.
     Incluye "> [!quote] Leer en voz alta", "## Notas DM" y "## Pruebas y CDs" con formato:
     - Percepción CD 14 | Nota | exito: pista:[[Nombre]] (privado), texto:Mensaje (privado) | fallo: dano:2d6 Veneno, condicion:Envenenado`;

function normKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function stripQuotes(val) {
  const s = String(val ?? '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function stripWikilink(raw) {
  let s = stripQuotes(raw).trim();
  if (s.startsWith('!')) s = s.slice(1);
  const m = s.match(/^\[\[([^\]]+)\]\]$/);
  if (m) {
    const inner = m[1].split('|')[0].split('#')[0].trim();
    const parts = inner.split('/');
    return parts[parts.length - 1].replace(/\.md$/i, '').trim();
  }
  return s.replace(/\.md$/i, '').trim();
}

function parseScalar(raw) {
  const s = stripQuotes(raw);
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === '' || s === 'null' || s === '~') return '';
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

/**
 * Lightweight YAML frontmatter parser tailored for Obsidian notes,
 * supporting scalars, inline arrays, multiline arrays, and nested `contenedores:` objects.
 */
export function parseFrontmatter(markdown) {
  const text = String(markdown || '').replace(/\r\n/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: text };

  const yamlBlock = match[1];
  const body = match[2] || '';
  const data = {};
  const lines = yamlBlock.split('\n');

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i++;
      continue;
    }

    const topMatch = line.match(/^([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)\s*:\s*(.*)$/);
    if (!topMatch) {
      i++;
      continue;
    }

    const key = normKey(topMatch[1]);
    const rest = topMatch[2].trim();

    // Inline array: [a, b]
    if (rest.startsWith('[') && rest.endsWith(']')) {
      const inner = rest.slice(1, -1).trim();
      data[key] = inner
        ? inner.split(',').map(x => parseScalar(x.trim())).filter(x => x !== '')
        : [];
      i++;
      continue;
    }

    // Scalar value on same line
    if (rest !== '') {
      data[key] = parseScalar(rest);
      i++;
      continue;
    }

    // Multiline list or nested list of objects (e.g. contenedores:)
    const arr = [];
    i++;
    while (i < lines.length) {
      const sub = lines[i];
      if (!sub.trim() || sub.trim().startsWith('#')) {
        i++;
        continue;
      }
      if (!/^\s+/.test(sub)) break;

      const listItemMatch = sub.match(/^\s+-\s+(.*)$/);
      if (listItemMatch) {
        const itemRest = listItemMatch[1].trim();
        const objProp = itemRest.match(/^([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)\s*:\s*(.*)$/);
        if (objProp) {
          const obj = {};
          const objKey = normKey(objProp[1]);
          obj[objKey] = parseScalar(objProp[2]);
          const itemIndent = sub.match(/^(\s*)/)[1].length;
          i++;
          while (i < lines.length) {
            const nl = lines[i];
            if (!nl.trim() || nl.trim().startsWith('#')) { i++; continue; }
            const nlIndent = nl.match(/^(\s*)/)[1].length;
            if (nlIndent <= itemIndent) break;
            const nestedProp = nl.match(/^\s+([A-Za-z0-9_áéíóúñÁÉÍÓÚÑ-]+)\s*:\s*(.*)$/);
            if (nestedProp) {
              const nk = normKey(nestedProp[1]);
              const nr = nestedProp[2].trim();
              if (nr.startsWith('[') && nr.endsWith(']')) {
                const inner = nr.slice(1, -1).trim();
                obj[nk] = inner ? inner.split(',').map(x => parseScalar(x.trim())).filter(x => x !== '') : [];
                i++;
              } else if (nr !== '') {
                obj[nk] = parseScalar(nr);
                i++;
              } else {
                const subArr = [];
                const propIndent = nlIndent;
                i++;
                while (i < lines.length) {
                  const sl = lines[i];
                  if (!sl.trim()) { i++; continue; }
                  const slIndent = sl.match(/^(\s*)/)[1].length;
                  if (slIndent <= propIndent) break;
                  const sm = sl.match(/^\s+-\s+(.*)$/);
                  if (sm) subArr.push(parseScalar(sm[1]));
                  i++;
                }
                obj[nk] = subArr;
              }
            } else {
              i++;
            }
          }
          arr.push(obj);
          continue;
        }
        arr.push(parseScalar(itemRest));
        i++;
        continue;
      }
      i++;
    }
    data[key] = arr;
  }

  return { data, body };
}

function extractSections(body) {
  const sections = { _intro: [] };
  let current = '_intro';
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+)$/);
    if (h2) {
      current = normKey(h2[1]);
      if (!sections[current]) sections[current] = [];
      continue;
    }
    if (current === '_intro' && /^#\s+/.test(line)) {
      continue; // skip H1 title
    }
    sections[current].push(line);
  }

  const result = {};
  for (const [k, arr] of Object.entries(sections)) {
    result[k] = arr.join('\n').trim();
  }
  return result;
}

function extractReadAloudCallout(body) {
  const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
  let capturing = false;
  const captured = [];
  for (const line of lines) {
    if (!capturing && /^>\s*\[!(quote|leer|read|info)\]/i.test(line)) {
      capturing = true;
      continue;
    }
    if (capturing) {
      if (line.startsWith('>')) {
        captured.push(line.replace(/^>\s?/, ''));
      } else {
        break;
      }
    }
  }
  return captured.join('\n').trim();
}

function stripCalloutsFromText(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  let inCallout = false;
  for (const line of lines) {
    if (/^>\s*\[!(quote|leer|read|info)\]/i.test(line)) {
      inCallout = true;
      continue;
    }
    if (inCallout) {
      if (line.startsWith('>')) continue;
      inCallout = false;
    }
    if (/^!\[\[[^\]]+\]\]$/.test(line.trim())) continue;
    out.push(line);
  }
  return out.join('\n').trim();
}

function parseHaggleTiersString(raw) {
  if (!raw) return DEFAULT_HAGGLE_TIERS;
  const pairs = String(raw).split(',').map(s => s.trim()).filter(Boolean);
  const parsed = pairs.map(p => {
    const [dcStr, pctStr] = p.split(':').map(x => x.trim());
    return { dc: Number(dcStr) || 12, pct: Number(pctStr) || 0 };
  }).filter(t => t.dc > 0);
  return parsed.length > 0 ? normalizeHaggleTiers(parsed) : DEFAULT_HAGGLE_TIERS;
}

function parseMerchantStockLines(lines) {
  if (!Array.isArray(lines)) return [];
  return lines.map(raw => {
    const parts = String(raw || '').split('|').map(s => s.trim());
    const title = parts[0] || '';
    if (!title) return null;
    return {
      id: generateId(),
      title,
      price: parts[1] || '',
      subtitle: parts[1] || '',
      itemCategory: parts[2] || 'Equipo',
      quantity: Number(parts[3]) || 1,
      forSale: true,
    };
  }).filter(Boolean);
}

function parseEffectClause(rawClause, { resolveResource, resolveCreature }) {
  const s = String(rawClause || '').trim();
  if (!s) return null;
  const id = `ef_${generateId()}`;

  const dmgMatch = s.match(/^(?:dano|daño|damage)\s*:\s*(.+)$/i);
  if (dmgMatch) {
    let rest = dmgMatch[1].trim();
    const half = /\(mitad\)/i.test(rest);
    rest = rest.replace(/\(mitad\)/gi, '').trim();
    const parts = rest.split(/\s+/);
    const formula = parts[0] || '1d6';
    const damageType = parts.slice(1).join(' ') || 'Perforante';
    return { id, type: 'damage', formula, damageType, half };
  }

  const condMatch = s.match(/^(?:condicion|condición|condition)\s*:\s*(.+)$/i);
  if (condMatch) {
    return { id, type: 'condition', condition: condMatch[1].trim() };
  }

  const clueMatch = s.match(/^(?:pista|clue)\s*:\s*(.+)$/i);
  if (clueMatch) {
    let rest = clueMatch[1].trim();
    let delivery = 'chat_private';
    if (/\(inventario\)/i.test(rest)) delivery = 'inventory';
    else if (/\(publico|público\)/i.test(rest)) delivery = 'chat_public';
    rest = rest.replace(/\((inventario|publico|público|privado)\)/gi, '').trim();
    const cleanName = stripWikilink(rest);
    const res = resolveResource(cleanName, 'description');
    return {
      id,
      type: 'clue',
      resourceId: res?.id || '',
      resourceTitle: res?.title || cleanName,
      delivery,
    };
  }

  const itemMatch = s.match(/^(?:objeto|item)\s*:\s*(.+)$/i);
  if (itemMatch) {
    const cleanName = stripWikilink(itemMatch[1]);
    const res = resolveResource(cleanName, 'item');
    return {
      id,
      type: 'item',
      resourceId: res?.id || '',
      resourceTitle: res?.title || cleanName,
    };
  }

  const crMatch = s.match(/^(?:criatura|personaje|enemigo|creature)\s*:\s*(.+)$/i);
  if (crMatch) {
    const cleanName = stripWikilink(crMatch[1]);
    const cr = resolveCreature(cleanName);
    return {
      id,
      type: 'creature',
      creatureId: cr?.id || '',
      creatureName: cr?.name || cleanName,
    };
  }

  const txtMatch = s.match(/^(?:texto|text|nota|narrativa)\s*:\s*(.+)$/i);
  const rawText = txtMatch ? txtMatch[1].trim() : s;
  let visibility = 'private';
  if (/\(publico|público\)/i.test(rawText)) visibility = 'public';
  else if (/\(dm|solo dm\)/i.test(rawText)) visibility = 'dm_only';
  const cleanText = rawText.replace(/\((publico|público|privado|dm|solo dm)\)/gi, '').trim();
  return { id, type: 'narrative', text: cleanText, visibility };
}

function parseChecksSection(sectionText, resolvers) {
  if (!sectionText) return [];
  const lines = sectionText.split('\n').map(l => l.trim()).filter(l => l.startsWith('-'));
  const checks = [];

  for (const line of lines) {
    const content = line.replace(/^-\s*/, '').trim();
    const parts = content.split('|').map(p => p.trim());
    if (!parts[0]) continue;

    const headerMatch = parts[0].match(/^(.+?)\s+CD\s+(\d+)$/i);
    const skill = headerMatch ? headerMatch[1].trim() : parts[0];
    const dc = headerMatch ? headerMatch[2] : '14';
    let note = '';
    const onSuccess = [];
    const onFailure = [];

    for (let j = 1; j < parts.length; j++) {
      const seg = parts[j];
      const succMatch = seg.match(/^(?:exito|éxito|success)\s*:\s*(.+)$/i);
      const failMatch = seg.match(/^(?:fallo|failure|fail)\s*:\s*(.+)$/i);
      if (succMatch) {
        succMatch[1].split(',').forEach(cl => {
          const ef = parseEffectClause(cl, resolvers);
          if (ef) onSuccess.push(ef);
        });
      } else if (failMatch) {
        failMatch[1].split(',').forEach(cl => {
          const ef = parseEffectClause(cl, resolvers);
          if (ef) onFailure.push(ef);
        });
      } else if (!note) {
        note = seg;
      }
    }

    checks.push({
      id: generateId(),
      skill,
      dc,
      note,
      onSuccess,
      onFailure,
    });
  }

  return checks;
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`No se pudo leer ${file.name}`));
    reader.readAsText(file);
  });
}

function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`No se pudo leer la imagen ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Parses an Obsidian vault folder (FileList from <input webkitdirectory>) into
 * a complete module bundle (`dnd-module-v1`) + creatures list ready for import.
 */
export async function parseObsidianVaultFiles(fileList) {
  const files = Array.from(fileList || []);
  const warnings = [];

  const mdFiles = [];
  const imageIndex = new Map(); // normalized path or basename -> File

  for (const f of files) {
    const rel = String(f.webkitRelativePath || f.name).replace(/\\/g, '/');
    const segments = rel.split('/');
    // Drop top-level vault folder name for relative matching
    const innerRel = segments.length > 1 ? segments.slice(1).join('/') : rel;

    if (
      segments.some(s => s.startsWith('.') || normKey(s) === 'plantillas' || normKey(s) === 'templates')
    ) {
      continue;
    }

    if (/\.md$/i.test(f.name)) {
      if (['leeme_obsidian.md', 'readme.md'].includes(f.name.toLowerCase())) continue;
      mdFiles.push({ file: f, rel: innerRel, baseName: f.name.replace(/\.md$/i, '') });
    } else if (/\.(png|jpe?g|webp|gif)$/i.test(f.name)) {
      imageIndex.set(normKey(innerRel), f);
      imageIndex.set(normKey(f.name), f);
    }
  }

  if (mdFiles.length === 0) {
    throw new Error('No se encontraron archivos Markdown (.md) válidos en la carpeta seleccionada (las carpetas Plantillas y ocultas se ignoran).');
  }

  const parsedNotes = [];
  for (const item of mdFiles) {
    const raw = await readFileAsText(item.file);
    const { data, body } = parseFrontmatter(raw);
    const tipo = normKey(data.tipo || data.type || '');
    if (!tipo) continue;
    parsedNotes.push({
      ...item,
      tipo,
      data,
      body,
      sections: extractSections(body),
    });
  }

  if (parsedNotes.length === 0) {
    throw new Error('Ningún archivo .md tiene la propiedad YAML "tipo:" (modulo, mapa, objeto, pista, peligro, personaje o bloque).');
  }

  const now = Date.now();
  const moduleNote = parsedNotes.find(n => n.tipo === 'modulo' || n.tipo === 'module');
  const firstRel = String(files[0]?.webkitRelativePath || '').split('/')[0];
  const moduleName = String(moduleNote?.data?.nombre || moduleNote?.data?.titulo || firstRel || 'Módulo Obsidian').trim();
  const moduleDescription = moduleNote ? stripCalloutsFromText(moduleNote.body) : '';

  const resources = [];
  const images = {};
  const creatures = [];
  const resourceByNormTitle = new Map();
  const creatureByNormName = new Map();

  const registerResource = (res, baseName) => {
    resources.push(res);
    if (res.title) resourceByNormTitle.set(normKey(res.title), res);
    if (baseName) resourceByNormTitle.set(normKey(baseName), res);
  };

  // Pass 1: Resources (mapa, objeto, pista, peligro) + Personajes
  for (const note of parsedNotes) {
    const { tipo, data, body, sections, baseName } = note;
    const title = String(data.titulo || data.nombre || baseName).trim();
    const tags = Array.isArray(data.etiquetas || data.tags)
      ? (data.etiquetas || data.tags).join(', ')
      : String(data.etiquetas || data.tags || '');

    if (tipo === 'mapa' || tipo === 'map') {
      const imgRef = stripWikilink(data.imagen || data.image || '');
      let localImageId = null;
      let imageUrl = '';
      if (imgRef) {
        if (/^https?:\/\//i.test(imgRef)) {
          imageUrl = imgRef;
        } else {
          const imgFile = imageIndex.get(normKey(imgRef)) || imageIndex.get(normKey(imgRef.split('/').pop()));
          if (imgFile) {
            const dataUrl = await readImageAsDataUrl(imgFile);
            localImageId = `img_${generateId()}`;
            images[localImageId] = { id: localImageId, dataUrl, name: imgFile.name, createdAt: now };
          } else {
            warnings.push(`Mapa "${title}": no se encontró la imagen "${imgRef}" en la carpeta.`);
          }
        }
      }
      registerResource({
        id: generateId(),
        type: 'map',
        title,
        content: stripCalloutsFromText(sections._intro || body),
        localImageId,
        imageUrl,
        pinnedToModule: Boolean(data.recurrente),
        dmNotes: sections['notas privadas dm'] || sections['notas dm'] || '',
        tags,
        createdAt: now,
        updatedAt: now,
      }, baseName);
    } else if (tipo === 'objeto' || tipo === 'item') {
      registerResource({
        id: generateId(),
        type: 'item',
        subtype: String(data.subtipo || 'gear'),
        title,
        itemCategory: String(data.categoria || ''),
        price: String(data.precio ?? ''),
        rarity: String(data.rareza || ''),
        weight: data.peso !== undefined && data.peso !== '' ? Number(data.peso) : '',
        isContainer: Boolean(data.contenedor),
        containerSlots: data.espacios_max !== undefined && data.espacios_max !== '' ? Number(data.espacios_max) : '',
        containerMaxWeight: data.peso_max !== undefined && data.peso_max !== '' ? Number(data.peso_max) : '',
        weaponDmg: String(data.arma_dano || ''),
        weaponExtraDmg: String(data.arma_dano_extra || ''),
        weaponMagicBonus: data.arma_bono !== undefined && data.arma_bono !== '' ? Number(data.arma_bono) : '',
        weaponMastery: String(data.arma_maestria || ''),
        weaponRange: String(data.arma_alcance || ''),
        content: stripCalloutsFromText(sections._intro || ''),
        dmNotes: sections['notas privadas dm'] || sections['notas dm'] || '',
        tags,
        createdAt: now,
        updatedAt: now,
      }, baseName);
    } else if (tipo === 'pista' || tipo === 'lore' || tipo === 'description') {
      registerResource({
        id: generateId(),
        type: 'description',
        subtype: String(data.subtipo || 'clue'),
        title,
        content: stripCalloutsFromText(sections._intro || ''),
        dmNotes: sections['notas privadas dm'] || sections['notas dm'] || '',
        tags,
        createdAt: now,
        updatedAt: now,
      }, baseName);
    } else if (tipo === 'peligro' || tipo === 'trampa' || tipo === 'hazard') {
      registerResource({
        id: generateId(),
        type: 'hazard',
        subtype: String(data.subtipo || 'trap_mech'),
        title,
        detectDc: String(data.cd_deteccion ?? ''),
        disarmDc: String(data.cd_desarme ?? ''),
        damageOrEffect: String(data.dano_efecto || ''),
        content: stripCalloutsFromText(sections._intro || ''),
        dmNotes: sections['notas privadas dm'] || sections['notas dm'] || '',
        tags,
        createdAt: now,
        updatedAt: now,
      }, baseName);
    } else if (tipo === 'personaje' || tipo === 'pnj' || tipo === 'npc' || tipo === 'enemigo' || tipo === 'jefe') {
      const rawRol = normKey(data.rol || (tipo === 'enemigo' ? 'enemy' : tipo === 'jefe' ? 'boss' : 'neutral'));
      const creatureType = ['enemy', 'enemigo'].includes(rawRol)
        ? 'enemy'
        : ['boss', 'jefe'].includes(rawRol)
          ? 'boss'
          : 'neutral';
      const maxHp = Math.max(1, Number(data.pv ?? data.hp ?? 10) || 10);
      const ac = Math.max(1, Number(data.ca ?? data.ac ?? 10) || 10);
      const crObj = {
        id: generateId(),
        name: title,
        type: creatureType,
        ac,
        maxHp,
        currentHp: maxHp,
        tempHp: 0,
        initiative: 0,
        cr: String(data.vd ?? data.cr ?? ''),
        attitude: String(data.actitud || 'neutral'),
        factionName: String(data.faccion || ''),
        description: sections['descripcion'] || sections['descripción'] || stripCalloutsFromText(sections._intro || ''),
        dialogue: sections['dialogos clave'] || sections['diálogos clave'] || sections['dialogos'] || '',
        dmNotes: sections['secretos dm'] || sections['notas privadas dm'] || sections['notas dm'] || '',
        isMerchant: Boolean(data.mercader),
        haggleNote: String(data.regateo_actitud || ''),
        haggleTiers: parseHaggleTiersString(data.regateo_niveles),
        merchantItems: parseMerchantStockLines(data.tienda),
        inCombat: false,
        conditions: [],
        stats: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
      };
      creatures.push(crObj);
      creatureByNormName.set(normKey(title), crObj);
      creatureByNormName.set(normKey(baseName), crObj);
    }
  }

  const resolveResource = (name, preferredType = null) => {
    const key = normKey(stripWikilink(name));
    const found = resourceByNormTitle.get(key);
    if (found && (!preferredType || found.type === preferredType)) return found;
    return resources.find(r => normKey(r.title) === key && (!preferredType || r.type === preferredType)) || found || null;
  };

  const resolveCreature = (name) => {
    const key = normKey(stripWikilink(name));
    return creatureByNormName.get(key) || creatures.find(c => normKey(c.name) === key) || null;
  };

  // Pass 2: Scene Blocks grouped into Sessions
  const blockNotes = parsedNotes
    .filter(n => n.tipo === 'bloque' || n.tipo === 'escena' || n.tipo === 'scene')
    .sort((a, b) => {
      const sa = Number(a.data.sesion) || 1;
      const sb = Number(b.data.sesion) || 1;
      if (sa !== sb) return sa - sb;
      return (Number(a.data.orden) || 999) - (Number(b.data.orden) || 999);
    });

  const sessionsMap = new Map(); // sessionNum -> session obj
  const blockIdByNormTitle = new Map();
  const pendingExits = []; // { sceneObj, exitNames }

  for (const note of blockNotes) {
    const { data, body, sections, baseName } = note;
    const sessNum = Math.max(1, Number(data.sesion) || 1);
    const sessTitle = String(data.sesion_titulo || `Sesión ${sessNum}`).trim();

    if (!sessionsMap.has(sessNum)) {
      sessionsMap.set(sessNum, {
        id: generateId(),
        number: sessNum,
        title: sessTitle,
        date: new Date().toISOString().split('T')[0],
        status: 'planned',
        notes: '',
        linkedResourceIds: [],
        scenes: [],
        createdAt: now,
        updatedAt: now,
      });
    }
    const sess = sessionsMap.get(sessNum);

    const sceneTitle = String(data.titulo || data.nombre || baseName).trim();
    const resIds = new Set();
    const crIds = new Set();

    const linkResList = (arr, preferredType = null) => {
      (Array.isArray(arr) ? arr : []).forEach(raw => {
        const res = resolveResource(raw, preferredType);
        if (res) resIds.add(res.id);
        else if (raw) warnings.push(`Bloque "${sceneTitle}": no se encontró el recurso "${stripWikilink(raw)}".`);
      });
    };

    linkResList(data.mapas, 'map');
    linkResList(data.pistas, 'description');
    linkResList(data.objetos, 'item');
    linkResList(data.peligros, 'hazard');

    (Array.isArray(data.personajes) ? data.personajes : []).forEach(raw => {
      const cr = resolveCreature(raw);
      if (cr) crIds.add(cr.id);
      else if (raw) warnings.push(`Bloque "${sceneTitle}": no se encontró el personaje "${stripWikilink(raw)}".`);
    });

    // Containers inside block
    const containers = (Array.isArray(data.contenedores) ? data.contenedores : [])
      .filter(c => c && typeof c === 'object')
      .map(c => {
        const ctrRes = c.objeto_contenedor ? resolveResource(c.objeto_contenedor, 'item') : null;
        if (ctrRes) resIds.add(ctrRes.id);
        const itemIds = [];
        (Array.isArray(c.objetos) ? c.objetos : []).forEach(rawIt => {
          const itRes = resolveResource(rawIt, 'item');
          if (itRes) {
            itemIds.push(itRes.id);
            resIds.add(itRes.id);
          } else if (rawIt) {
            warnings.push(`Contenedor "${c.nombre || 'Contenedor'}": no se encontró el objeto "${stripWikilink(rawIt)}".`);
          }
        });
        return {
          id: `ctr_${generateId()}`,
          title: String(c.nombre || ctrRes?.title || 'Contenedor').trim(),
          containerResourceId: ctrRes?.id || '',
          maxSlots: c.espacios_max !== undefined && c.espacios_max !== '' ? Number(c.espacios_max) : (ctrRes?.containerSlots ?? ''),
          maxWeight: c.peso_max !== undefined && c.peso_max !== '' ? Number(c.peso_max) : (ctrRes?.containerMaxWeight ?? ''),
          itemIds,
        };
      });

    const checksText = sections['pruebas y cds'] || sections['pruebas'] || '';
    const checks = parseChecksSection(checksText, { resolveResource, resolveCreature });
    const readAloud = extractReadAloudCallout(body);
    const dmNotes = sections['notas dm'] || sections['notas privadas dm'] || '';

    const sceneObj = {
      id: generateId(),
      title: sceneTitle,
      template: 'blank',
      durationMin: Number(data.duracion) || 45,
      mood: String(data.ambiente || ''),
      readAloud,
      checks,
      resourceIds: Array.from(resIds),
      creatureIds: Array.from(crIds),
      containers,
      connectedSceneIds: [],
      notes: dmNotes,
      done: false,
    };

    sess.scenes.push(sceneObj);
    resIds.forEach(rid => {
      if (!sess.linkedResourceIds.includes(rid)) sess.linkedResourceIds.push(rid);
    });

    blockIdByNormTitle.set(normKey(sceneTitle), sceneObj.id);
    blockIdByNormTitle.set(normKey(baseName), sceneObj.id);
    if (Array.isArray(data.salidas) && data.salidas.length > 0) {
      pendingExits.push({ sceneObj, exitNames: data.salidas });
    }
  }

  // Pass 3: Resolve block-to-block exits
  pendingExits.forEach(({ sceneObj, exitNames }) => {
    exitNames.forEach(raw => {
      const tid = blockIdByNormTitle.get(normKey(stripWikilink(raw)));
      if (tid && tid !== sceneObj.id && !sceneObj.connectedSceneIds.includes(tid)) {
        sceneObj.connectedSceneIds.push(tid);
      }
    });
  });

  const sessions = Array.from(sessionsMap.values()).sort((a, b) => a.number - b.number);
  const moduleObj = {
    id: generateId(),
    name: moduleName,
    description: moduleDescription,
    resources,
    sessions,
    createdAt: now,
    updatedAt: now,
  };

  return {
    moduleBundle: {
      format: 'dnd-module-v1',
      module: moduleObj,
      images,
    },
    creatures,
    warnings,
    summary: {
      moduleName,
      maps: resources.filter(r => r.type === 'map').length,
      items: resources.filter(r => r.type === 'item').length,
      containers: sessions.reduce((acc, s) => acc + s.scenes.reduce((a, sc) => a + (sc.containers?.length || 0), 0), 0),
      clues: resources.filter(r => r.type === 'description').length,
      hazards: resources.filter(r => r.type === 'hazard').length,
      creatures: creatures.length,
      sessions: sessions.length,
      blocks: sessions.reduce((acc, s) => acc + s.scenes.length, 0),
      images: Object.keys(images).length,
    },
  };
}

/**
 * Converts Obsidian wikilinks like [[Objetivo|Alias]] -> Alias and [[Objetivo]] -> Objetivo
 * while leaving image/file embeds (![[...]]) untouched.
 */
export function stripObsidianWikilinks(text) {
  if (!text) return '';
  return String(text).replace(/(?<!!)\[\[([^[\]]+)\]\]/g, (_, inner) => {
    const parts = inner.split('|');
    if (parts.length > 1) return parts.slice(1).join('|').trim();
    const target = parts[0].split('#')[0].trim();
    const segments = target.split('/');
    return segments[segments.length - 1].replace(/\.md$/i, '').trim();
  });
}
