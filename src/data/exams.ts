import { AreaCode, BankQuestion, ExamKey, ExamMeta, MacroId } from '../types';

export const N = 180;
export const LIMIT = 3 * 3600 * 1000; // 3 hours in ms

export const EXAMS: ExamMeta[] = [
  { id: 'e20260705', fecha: '05.07.2026', year: 2026, tipo: '3° extraordinario', nombre: 'ENAM 3° extraordinario 05.07.2026', bank: 'banco/e20260705.json' },
  { id: 'e20260426', fecha: '26.04.2026', year: 2026, tipo: '2° extraordinario', nombre: 'ENAM 2° extraordinario 26.04.2026', bank: 'banco/e20260426.json' },
  { id: 'e20251207', fecha: '07.12.2025', year: 2025, tipo: '1° extraordinario', nombre: 'ENAM 1° extraordinario 07.12.2025', bank: 'banco/e20251207.json' },
  { id: 'e20251012i', fecha: '12.10.2025', year: 2025, tipo: 'Ordinario (internos)', nombre: 'ENAM Ordinario (internos) 12.10.2025', corto: '12.10.2025 internos', bank: 'banco/e20251012i.json' },
  { id: 'e20251012p', fecha: '12.10.2025', year: 2025, tipo: 'Ordinario (preinternos)', nombre: 'ENAM Ordinario (preinternos) 12.10.2025', corto: '12.10.2025 preinternos' },
  { id: 'e20250330', fecha: '30.03.2025', year: 2025, tipo: '1° extraordinario', nombre: 'ENAM 1° extraordinario 30.03.2025', bank: 'banco/e20250330.json' },
  { id: 'e20241117', fecha: '17.11.2024', year: 2024, tipo: 'Ordinario', nombre: 'ENAM Ordinario 17.11.2024', bank: 'banco/e20241117.json' },
  { id: 'e20240714', fecha: '14.07.2024', year: 2024, tipo: '2° extraordinario', nombre: 'ENAM 2° extraordinario 14.07.2024', bank: 'banco/e20240714.json' },
  { id: 'e20240317', fecha: '17.03.2024', year: 2024, tipo: '1° extraordinario', nombre: 'ENAM 1° extraordinario 17.03.2024', bank: 'banco/e20240317.json' },
  { id: 'e20231203', fecha: '03.12.2023', year: 2023, tipo: 'Ordinario', nombre: 'ENAM Ordinario 03.12.2023', bank: 'banco/e20231203.json' },
  { id: 'e20220515', fecha: '15.05.2022', year: 2022, tipo: '1° extraordinario', nombre: 'ENAM 1° extraordinario 15.05.2022', bank: 'banco/e20220515.json', nota: 'Fuente escaneada; ASPEFAM no lo publicó' },
  { id: 'e20220320', fecha: '20.03.2022', year: 2022, tipo: 'Ordinario', nombre: 'ENAM Ordinario 20.03.2022', nota: 'Transcripción de una academia; ASPEFAM no lo publicó' },
  { id: 'e20210829', fecha: '29.08.2021', year: 2021, tipo: '2° extraordinario, virtual', nombre: 'ENAM 2° extraordinario 29.08.2021', bank: 'banco/e20210829.json', nota: 'Alternativas reordenadas' },
  { id: 'e20210605', fecha: '05.06.2021', year: 2021, tipo: '1° extraordinario, virtual', nombre: 'ENAM 1° extraordinario 05.06.2021', nota: 'Alternativas reordenadas' },
  { id: 'e20210425', fecha: '25.04.2021', year: 2021, tipo: 'Ordinario, virtual', nombre: 'ENAM Ordinario 25.04.2021', nota: 'Alternativas reordenadas' },
  { id: 'e20200308', fecha: '08.03.2020', year: 2020, tipo: 'Extraordinario', nombre: 'ENAM Extraordinario 08.03.2020' },
];

export const EXAMS_BY_ID: Record<string, ExamMeta> = Object.fromEntries(EXAMS.map((e) => [e.id, e]));

export const CLAVES: Record<string, ExamKey> = {
  e20260705: { est: 'rev', k: 'DDACABDABDDCAACAAACBBABCBCADBDCDDDCADBDBBDCCBCBCCDDCDBBADDBADCDAACCAAADDCCADDDDBDBBBCDDDCACDBAAABDBDACCBCABAABBDCBCACCADBADDBABCBBDDACCDCBABADBCDBBCDDCCAABDCBADBCCCBCBABBDACBDABDBC', d: { 21: 'C', 43: 'A', 60: 'C', 79: 'C', 96: 'B', 105: 'A', 117: 'B', 126: 'B', 147: '', 154: 'B', 170: 'A' } },
  e20260426: { est: 'rev', k: 'BCDCACABDBABABBDACDADBCAAAADABABCDABDCCBCDAADCACDADCDAAABCDCCCBABDBADDDCABBBBDBACCDDDBBDDCDABABDCAACDDDADDCBDADBABBBABABACDACBCCBDDCABAACDBDBACCBBAABDCCDABCCCCBCDCDCADCACBABCABDDCD', d: { 7: 'B', 36: 'A', 60: 'A', 86: 'C', 98: 'B', 102: 'C', 112: 'D', 136: 'D', 146: 'A', 148: 'D', 176: 'A', 178: 'A' } },
  e20251207: { est: 'rev', k: 'BABCDBDDBABAADACDCBDDBDABBDACADBCACCCCBDBABDABCCAACACBACDDAADCCCBCABDDDBBABBABBDBDAADADABADBABADABDBABBCBDDABDAACDAAADAAADBDBBACBBBACDACACDAABADACCCBDABAADBAAABACABCBDDDACDADBCDDBB', d: { 6: 'A', 22: 'A', 38: 'B', 116: 'C', 133: 'A', 149: 'C', 168: 'C' } },
  e20251012i: { est: 'rev', k: 'DADDBADABBCADDBABADCBBCACDDACCBCAACBCBCBBACCBBBABADADADACBDDAADCACBADBAABCCDDBACBDACBABADDACDCCABCCABCDBCADBDBCACCDDCCDBAAABCDDDADDDDBABBCDBBBABACDAADCBDBBDBABADDCDDCDBCCCADCBCCACA', d: { 1: 'C', 3: 'B', 29: 'B', 39: 'A', 65: 'B', 67: 'A', 75: 'B', 82: 'B', 97: 'D', 105: 'D', 115: 'C', 133: 'B', 142: 'C', 144: 'C', 156: 'A', 167: 'B' } },
  e20251012p: { est: 'pre', k: 'DADABDACCDDABADDBADCCCCCACCBDCACCCDBADACDAADDCACCDBDADBBBCABABCACCBDBDBBDCCDDDDDDBBCCADCCBBBCCBCCBBAABCDAADBBADACAACBADCBDBBAADACCCACABDDACDCBACCADBCBBDADBACBBBDCDCADBAABBAAACAABCD', d: { 1: 'B', 2: 'C', 8: 'D', 40: 'B', 44: 'A', 45: 'B', 48: 'A', 50: 'A', 52: 'C', 68: 'C', 69: 'C', 74: 'B', 88: 'A', 97: 'A', 121: 'A', 122: 'A', 134: 'D', 163: 'C', 164: 'A' } },
  e20250330: { est: 'rev', k: 'ABDCCCAABCABBBCABBCCADCACABAAABCBABCBCBCCCACBCBABCABABBDABCCDABADDCDDADBBBDCDADBBBABAABBADCADADBDBAACCCCBDBADADDACCCDCAABCADBBABCCDADBDBADABABDACDCDCCBBDACDDBACCACCABBCCBDCBBCDBBCB', d: { 23: '', 26: 'C', 35: 'A', 60: '', 99: 'C', 153: '' } },
  e20241117: { est: 'rev', k: 'CAABCBDCCDBDABDBDDCCADCDBBBADABADACBCBBBBCDCBCACCCDCCDBBABABDBBDBCBBCDABCDCCDDCAAADACCADAACDDDDDBCCABBBDBABBBADAABBBABDDADCCCDCCBADCAACBBBADCBBABDBCCACBCDABAABACCABCDDDCBBAABCCDACD', d: { 9: 'A', 15: 'B', 28: 'BD', 55: 'D', 82: 'D', 113: 'D', 128: 'A' } },
  e20240714: { est: 'rev', k: 'DBBABDCDBCBCCDCDADAACCDABCCADBCCDACDDADBACDBDCAAADABDBCBABCBCABABAABADACBCAADDAADBBCCABCDDCCDCDDCDDDDDBBDCADABCCADDDDDBADCBDAADBADADDABCDBDDDAABCDABDCBADBADBDBACCBCCBDADACDBCCDAABD', d: { 24: 'D', 57: 'C', 68: 'D', 96: 'B', 134: 'C', 135: 'A', 142: 'C', 169: 'A' } },
  e20240317: { est: 'rev', k: 'BDDABDDAABBDDDDBCCCBBAADBCBDDBDBCBBCCDDBBADADCACBCDDCBADDDBAADCBAAADBABDBCABBAADBABCBDABBBCACCABDACDCACBDBACCCDDADBADBBADCDCABCCCDDDCDDCCAACDADCBCDCDBBAADCDCDDBCBACCBDACDCADDAADBCA', d: { 10: 'A', 26: 'D', 27: 'C', 59: 'A', 71: 'A', 78: 'D', 87: 'B', 109: '', 128: 'A', 153: '', 155: 'D' } },
  e20231203: { est: 'rev', k: 'ACDDBBBADDABCCBACCBDCCBABAACBBBDBBDBBDDCCAACBABABAAAABABBBCBCCBCBBDDBBACCAAAACDDCCBACCCADBAACBCCDBADAAABBCCDDDAACCDBBABDAADBCCADCACACDADCBAABBBADACADADDABAADDAADCDBBDDBDBCBDACDACDB', d: { 11: 'B', 23: 'C', 43: 'C', 54: 'A', 67: 'A', 68: 'B', 77: 'D', 101: 'D', 110: 'C', 111: 'C', 118: 'C', 142: 'A', 143: 'D', 168: 'D' } },
  e20220515: { est: 'rev', k: 'BCBBBBCDACBCAADDDABABCDCBDCADBBCAACCABCACBCBDABBBCDBBCCBBDBACDCBBBADCCBBDBADADABCADCDACADADBADDABCCCCCABBACBDAAABDCCBBDCDCCABCADCBDBBBBACBDDBAADDADBCCBCDBDDCAADDACADCACDCCCCDAAAADA', d: { 4: 'C', 7: 'D', 11: 'A', 24: 'D', 38: 'A', 51: 'A', 68: 'C', 73: 'C', 87: 'B', 127: 'C', 133: 'C', 136: 'B', 139: 'B', 150: 'B', 158: 'B', 172: 'D', 175: 'C', 179: 'A' } },
  e20220320: { est: 'pre3', k: 'BCDBDCABBDBACABACBACACCBDCDCABDBABDDADAACDDDADCCCAADADADAAADDCADCBBADBDDADCCAACBACABDABAABCACBBBBDCCDBACCCCCACCDACAAAACBCBCAACBCBDADAABAABADCACCABDCDCBBBAAABABBDBBBBDACADCDADBDCCDB', d: { 7: 'D', 11: 'A', 12: 'C', 18: 'A', 23: 'B', 27: 'B', 28: 'B', 31: 'B', 33: 'D', 41: 'A', 66: 'A', 69: 'C', 78: 'C', 96: 'C', 106: 'A', 108: 'A', 111: 'A', 114: 'D', 121: 'D', 127: 'D', 134: 'B', 136: 'B', 138: 'A', 152: 'C', 155: 'C', 164: 'D', 167: 'B', 173: 'C', 175: 'C' } },
  e20210829: { est: 'asp', k: 'CCAADBADCADADBCADDCCAADDADBACBDADCCCDCACDBDDDCAABABBBDCDCCABCBDACADDDDBCABBCAADDBCDAADBCADDCABBCCDCABCDDAABBCAAABCABBCBDBBCDBBCCCACAAAAACCBCDDDBCDDADDBCBAAABABBBBCBDDDBBBCDABCABCBC', d: { 62: '', 87: 'A', 111: 'B', 118: 'A', 129: 'D', 143: 'A', 166: 'A', 169: 'D' } },
  e20210605: { est: 'asp', k: 'BBABDBBAABAACAACADCCACDBBDACCBBADDBDDCACDCDADCCABCADDACCCCBBDBCACADDACDBBCACAAACCADBCDADDAACBACBCCBBCDDCBACACBBACCACBABDDBBDBDBBDADBCDABDABCDDDAACBDDCADDCABDDCBABBBCBBDDADAADBABCCD', d: { 39: 'C' } },
  e20210425: { est: 'asp', k: 'CADBDBADCBDBDACBABCAACBDCACBBACDDDCBDAADDDBCADABDADBAAADBBCBDADACAABCCDCBDDADCDCDABCABCDABCBCBAACDCABBABABDACBDCBCDBABADACCCBCADDCCBBCCAAABDCDCCABCDDDCCADBCACBDBCABCDADDBBBACABDBDA', d: {} },
  e20200308: { est: 'pre3', k: 'CDDDCBADCBADDACBAACDCCAADCBDDCADABAADDBBBAACDCBCABADDCBBCBCBABBCCDDCADCCACCADADADDDBABCCBBDDCACBACCCCBBDBCCDAABDBCAAADABACDAACDDABCAABCDDDDCDDBDABDBDBACBCAADDACABCBBAABCACADACADBDD', d: { 7: 'C', 9: 'D', 13: 'A', 37: 'C', 39: 'A', 45: 'A', 47: 'C', 50: 'A', 59: 'D', 67: 'C', 68: 'D', 76: 'C', 81: 'C', 93: 'A', 94: 'D', 127: 'B', 148: 'D', 160: 'D', 167: 'C', 171: 'A', 179: 'C' } },
};

export interface MacroMeta {
  id: MacroId;
  name: string;
  shortName: string;
  description: string;
  rubros: AreaCode[];
}

export interface RubroMeta {
  code: AreaCode;
  name: string;
  macro: MacroId;
  focus: string;
}

export const AREAS_META: {
  macros: MacroMeta[];
  rubros: Record<AreaCode, RubroMeta>;
} = {
  macros: [
    {
      id: 'A',
      name: 'A. Clínico Médicas',
      shortName: 'Clínico Médicas',
      description: 'Medicina Interna, Pediatría y atención de Emergencias y pacientes críticos.',
      rubros: ['MED', 'PED', 'EME'],
    },
    {
      id: 'B',
      name: 'B. Clínico Quirúrgicas',
      shortName: 'Clínico Quirúrgicas',
      description: 'Ginecología, Obstetricia y patología quirúrgica general y especializada.',
      rubros: ['GYO', 'CIR'],
    },
    {
      id: 'C',
      name: 'C. Transversales',
      shortName: 'Transversales',
      description: 'Salud Pública, Ciencias Básicas, Ética médica, Investigación y Gestión.',
      rubros: ['SP', 'CB', 'ETI', 'INV', 'GES'],
    },
  ],
  rubros: {
    MED: { code: 'MED', name: 'Medicina', macro: 'A', focus: 'Cardiología, Neumología, Endocrinología, Infectología, Nefrología y Neurología' },
    PED: { code: 'PED', name: 'Pediatría', macro: 'A', focus: 'Neonatología, vacunas, crecimiento, infecciones y urgencias pediátricas' },
    EME: { code: 'EME', name: 'Emergencias y Críticos', macro: 'A', focus: 'Soporte vital, shock, trauma, intoxicaciones y manejo inicial de urgencias' },
    GYO: { code: 'GYO', name: 'Gíneco Obstetricia', macro: 'B', focus: 'Control prenatal, hemorragias obstétricas, preeclampsia y patología ginecológica' },
    CIR: { code: 'CIR', name: 'Cirugía General', macro: 'B', focus: 'Abdomen agudo, hernias, traumatología, urología y patología biliar' },
    SP: { code: 'SP', name: 'Salud Pública y Prevención', macro: 'C', focus: 'Epidemiología, vigilancia, promoción, programas sanitarios y MAIS' },
    CB: { code: 'CB', name: 'Ciencias Básicas', macro: 'C', focus: 'Anatomía, fisiología, farmacología, microbiología y fisiopatología' },
    ETI: { code: 'ETI', name: 'Ética', macro: 'C', focus: 'Bioética, consentimiento informado, secreto profesional y deontología' },
    INV: { code: 'INV', name: 'Investigación', macro: 'C', focus: 'Bioestadística, diseños epidemiológicos, pruebas diagnósticas y lectura crítica' },
    GES: { code: 'GES', name: 'Gestión', macro: 'C', focus: 'Administración de servicios, calidad en salud, categorización y auditoría' },
  },
};

export const ALL_AREA_CODES: AreaCode[] = ['MED', 'PED', 'EME', 'GYO', 'CIR', 'SP', 'CB', 'ETI', 'INV', 'GES'];

/**
 * Preguntas demostrativas usadas únicamente si el usuario pulsa "Probar con muestra demostrativa"
 * antes de subir sus archivos JSON oficiales a public/banco/. Nunca se mezclan con simulacros reales.
 */
export const DEMO_QUESTIONS: Record<string, BankQuestion> = {
  '1': {
    a: 'MED',
    k: 'B',
    q: '[Muestra] Varón de 64 años con antecedente de hipertensión arterial y fibrilación auricular crónica acude por disnea de esfuerzo progresiva y ortopnea. Al examen: ingurgitación yugular, crépitos bibasales y edema maleolar bilateral. Ecocardiografía reporta FEVI de 32%. ¿Cuál de los siguientes grupos farmacológicos ha demostrado reducir la mortalidad en este escenario?',
    o: {
      A: 'Bloqueadores de canales de calcio no dihidropiridínicos',
      B: 'Inhibidores de la enzima convertidora de angiotensina (IECA)',
      C: 'Digoxina a dosis de impregnación',
      D: 'Diuréticos de asa en monoterapia continua',
    },
    e: 'Clave correcta (B — Inhibidores de la enzima convertidora de angiotensina (IECA)): En la insuficiencia cardiaca con fracción de eyección reducida (IC-FEr, FEVI ≤40%), los fármacos modificadores de enfermedad que disminuyen mortalidad son los IECA/ARNI, betabloqueadores seleccionados, antagonistas del receptor mineralocorticoide (ARM) e iSGLT2.\n\nDescarte de alternativas: Se descartan A (contraindicados por efecto inotrópico negativo en IC-FEr), C (digoxina reduce hospitalizaciones pero no mortalidad) y D (diuréticos de asa alivian congestión pero no reducen mortalidad).',
    b: [
      'Instituto Nacional Cardiovascular (INCOR — EsSalud Perú) / IETSI-EsSalud. Guías de Práctica Clínica para el Manejo de la Insuficiencia Cardiaca.',
      'Loscalzo J, Fauci AS, Kasper DL, et al. Harrison: Principios de Medicina Interna (21.ª ed.).',
      'European Society of Cardiology (ESC). Guidelines for the Diagnosis and Treatment of Acute and Chronic Heart Failure.',
    ],
  },
  '2': {
    a: 'PED',
    k: 'C',
    q: '[Muestra] Lactante de 8 meses traído por fiebre de 39 °C de 3 días de evolución que cede bruscamente, apareciendo inmediatamente después un exantema maculopapular rosado en tronco que se extiende a cuello y extremidades sin descamación. El niño luce en buen estado general. ¿Cuál es el diagnóstico más probable?',
    o: {
      A: 'Sarampión clásico',
      B: 'Eritema infeccioso (quinta enfermedad)',
      C: 'Exantema súbito (roséola infantil)',
      D: 'Escarlatina estreptocócica',
    },
    e: 'Clave correcta (C — Exantema súbito (roséola infantil)): El exantema súbito (causado por VHH-6) se caracteriza clásicamente por fiebre alta durante 3 a 5 días en un lactante en buen estado general, seguida de defervescencia brusca coincidente con la aparición de un exantema maculopapular rosado en tronco.\n\nDescarte de alternativas: Se descartan A (cursa con pródromo catarral, manchas de Koplik y exantema con fiebre activa), B (signo de la bofetada y encaje en extremidades) y D (exantema en papel de lija con faringoamigdalitis estreptocócica).',
    b: [
      'MINSA Perú / Instituto Nacional de Salud del Niño (INSN — Perú). Guías de Práctica Clínica de Enfermedades Exantemáticas en Pediatría.',
      'Kliegman RM, St. Geme JW, Blum NJ, et al. Nelson: Tratado de Pediatría (21.ª ed.).',
    ],
  },
  '3': {
    a: 'EME',
    k: 'A',
    q: '[Muestra] Mujer de 28 años ingresa a emergencia tras picadura de abeja con estridor laríngeo, sibilancias difusas, urticaria generalizada y presión arterial de 78/46 mmHg. ¿Cuál es la intervención farmacológica inicial de primera línea?',
    o: {
      A: 'Adrenalina intramuscular en cara anterolateral del muslo',
      B: 'Hidrocortisona endovenosa en bolo rápido',
      C: 'Clorfenamina endovenosa seguida de salbutamol nebulizado',
      D: 'Adrenalina subcutánea en región deltoidea',
    },
    e: 'Clave correcta (A — Adrenalina intramuscular en cara anterolateral del muslo): La adrenalina intramuscular (0.3–0.5 mg en adultos, solución 1:1000) en el vasto externo es el único tratamiento inicial de primera línea en anafilaxia; logra pico plasmático rápido y su retraso incrementa la mortalidad.\n\nDescarte de alternativas: Se descartan B y C (corticoides y antihistamínicos son coadyuvantes de inicio lento que nunca reemplazan a la adrenalina) y D (la vía subcutánea tiene absorción errática y lenta).',
    b: [
      'MINSA Perú / Hospital de Emergencias José Casimiro Ulloa (HEJCU — Perú). Guías de Práctica Clínica en Emergencias y Manejo del Shock Anafiláctico.',
      'Tintinalli JE, Ma OJ, Yealy DM, et al. Tintinalli: Medicina de Urgencias (9.ª ed.).',
    ],
  },
  '4': {
    a: 'GYO',
    k: 'D',
    q: '[Muestra] Gestante de 35 semanas con presión arterial de 164/112 mmHg en dos tomas separadas por 15 minutos, cefalea intensa frontal, escotomas y dolor en epigastrio. ¿Cuál es el fármaco de elección para la profilaxis de convulsiones eclámpticas?',
    o: {
      A: 'Fenitoína endovenosa en infusión lenta',
      B: 'Diazepam endovenoso según respuesta',
      C: 'Nifedipino oral de liberación inmediata',
      D: 'Sulfato de magnesio endovenoso',
    },
    e: 'Clave correcta (D — Sulfato de magnesio endovenoso): En preeclampsia con criterios de severidad, el sulfato de magnesio (esquema Zuspan: dosis de carga de 4 g EV seguida de mantenimiento 1–2 g/h) es el fármaco de elección comprobado para prevenir y tratar las convulsiones eclámpticas.\n\nDescarte de alternativas: Se descartan A y B (fenitoína y diazepam tienen menor eficacia y mayor riesgo neonatal que el sulfato de magnesio) y C (nifedipino controla la presión arterial, pero no previene eclampsia).',
    b: [
      'Instituto Nacional Materno Perinatal (INMP — MINSA Perú). Guías de Práctica Clínica y de Procedimientos en Obstetricia y Perinatología: Trastornos Hipertensivos del Embarazo.',
      'MINSA Perú. NTS N.° 105-MINSA/DGSP-V.01 (RM N.° 827-2013/MINSA): Norma Técnica de Salud para la Atención Integral de Salud Materna.',
      'Cunningham FG, Leveno KJ, Dashe JS, et al. Williams: Obstetricia (26.ª ed.).',
    ],
  },
  '5': {
    a: 'CIR',
    k: 'B',
    q: '[Muestra] Varón de 46 años acude por dolor intenso en hipocondrio derecho de 18 horas de evolución irradiado a escápula, acompañado de náuseas y fiebre de 38.4 °C. Al examen: signo de Murphy positivo. Ecografía muestra vesícula con pared de 5 mm, líquido perivesicular y cálculo impactado en bacinete. ¿Cuál es el manejo quirúrgico recomendado?',
    o: {
      A: 'Antibioticoterapia exclusiva y control ambulatorio en 6 meses',
      B: 'Colecistectomía laparoscópica temprana durante la hospitalización',
      C: 'Colangiopancreatografía retrógrada endoscópica (CPRE) urgente',
      D: 'Laparotomía exploratoria mediana de emergencia',
    },
    e: 'Clave correcta (B — Colecistectomía laparoscópica temprana durante la hospitalización): El cuadro corresponde a colecistitis aguda litiásica leve/moderada según criterios de Tokio (TG18). El tratamiento definitivo de elección es la colecistectomía laparoscópica temprana, idealmente dentro de las primeras 72 horas del inicio de síntomas.\n\nDescarte de alternativas: Se descartan A (alto riesgo de recurrencia y complicaciones), C (la CPRE se indica en coledocolitiasis o colangitis, no en colecistitis aislada) y D (la laparotomía abierta no es primera línea ante acceso laparoscópico disponible).',
    b: [
      'Hospital Nacional Edgardo Rebagliati Martins (HNERM) / Hospital Nacional Arzobispo Loayza (MINSA Perú). Guías de Práctica Clínica en Cirugía General y Patología Biliar.',
      'Townsend CM, Beauchamp RD, Evers BM, Mattox KL. Sabiston: Tratado de Cirugía (21.ª ed.).',
      'Tokyo Guidelines 2018 (TG18): Diagnostic Criteria and Severity Grading of Acute Cholangitis and Cholecystitis.',
    ],
  },
  '6': {
    a: 'SP',
    k: 'C',
    q: '[Muestra] En la historia natural de la enfermedad, la realización periódica de la prueba de Papanicolaou en mujeres asintomáticas para detectar lesiones premalignas del cuello uterino corresponde a qué nivel de prevención:',
    o: {
      A: 'Prevención primordial',
      B: 'Prevención primaria',
      C: 'Prevención secundaria',
      D: 'Prevención terciaria',
    },
    e: 'Clave correcta (C — Prevención secundaria): El tamizaje poblacional en personas aparentemente sanas (como el Papanicolaou o la prueba molecular de VPH) tiene como finalidad el diagnóstico precoz y el tratamiento oportuno en fase preclínica, definición exacta de la prevención secundaria.\n\nDescarte de alternativas: Se descartan A (evita el surgimiento de factores de riesgo), B (evita la aparición de la enfermedad, como la vacunación VPH) y D (rehabilitación y reducción de secuelas).',
    b: [
      'MINSA Perú. Guía de Práctica Clínica para la Prevención y Manejo del Cáncer de Cuello Uterino (RM N.° 1013-2016/MINSA) y Modelo de Cuidado Integral (RM N.° 030-2020/MINSA).',
      'Gordis L, Celentano DD, Szklo M. Gordis: Epidemiología (6.ª ed.).',
      'Organización Panamericana de la Salud (OPS/OMS). Módulos de Principios de Epidemiología para el Control de Enfermedades (MOPECE).',
    ],
  },
  '7': {
    a: 'CB',
    k: 'A',
    q: '[Muestra] Un paciente con lesión del nervio radial a nivel del surco espiral (canal de torsión) del húmero presentará característicamente cuál de las siguientes manifestaciones clínicas:',
    o: {
      A: 'Mano caída por parálisis de los extensores de muñeca y dedos',
      B: 'Mano en garra por compromiso de músculos interóseos y lumbricales mediales',
      C: 'Atrofia de la eminencia tenar con pérdida de la oposición del pulgar',
      D: 'Pérdida de la flexión del codo por parálisis del bíceps braquial',
    },
    e: 'Clave correcta (A — Mano caída por parálisis de los extensores de muñeca y dedos): El nervio radial inerva los músculos extensores del compartimento posterior del antebrazo. Su lesión en el surco espiral humeral produce parálisis de los extensores de muñeca y dedos ("mano caída"), preservando habitualmente la extensión del codo por inervación proximal del tríceps.\n\nDescarte de alternativas: Se descartan B (lesión del nervio cubital), C (lesión del nervio mediano) y D (lesión del nervio musculocutáneo).',
    b: [
      'Dalley AF, Agur AMR. Moore: Anatomía con Orientación Clínica (9.ª ed.).',
      'Bibliografía base de Ciencias Básicas Biomédicas referenciada por ASPEFAM (ENAM Perú).',
    ],
  },
  '8': {
    a: 'ETI',
    k: 'B',
    q: '[Muestra] Un paciente adulto competente, plenamente informado sobre los riesgos y beneficios de una transfusión sanguínea, rechaza el procedimiento por convicciones personales y deja constancia escrita de su decisión. ¿Qué principio bioético fundamenta respetar su rechazo?',
    o: {
      A: 'Principio de beneficencia',
      B: 'Principio de autonomía',
      C: 'Principio de justicia distributiva',
      D: 'Principio de paternalismo médico',
    },
    e: 'Clave correcta (B — Principio de autonomía): El principio de autonomía reconoce la capacidad y el derecho de toda persona adulta competente para tomar decisiones libres e informadas sobre su propia salud y cuerpo, incluyendo el rechazo expreso a un procedimiento médico.\n\nDescarte de alternativas: Se descartan A (orientado a buscar el bien clínico, pero limitado por la voluntad del paciente competente), C (distribución equitativa de recursos) y D (imponer la decisión médica sobre el paciente).',
    b: [
      'Perú. Ley N.° 26842 (Ley General de Salud) y Código de Ética y Deontología del Colegio Médico del Perú (CMP).',
      'Beauchamp TL, Childress JF. Principios de Ética Biomédica (8.ª ed.).',
    ],
  },
  '9': {
    a: 'INV',
    k: 'D',
    q: '[Muestra] Se evalúa una nueva prueba rápida para diagnóstico de dengue en 200 pacientes febriles. Si la prueba tiene una sensibilidad del 96% y una especificidad del 60%, ¿cuál es su principal utilidad clínica?',
    o: {
      A: 'Confirmar definitivamente el diagnóstico cuando el resultado es positivo',
      B: 'Reemplazar al estándar de oro en estudios de prevalencia',
      C: 'Calcular directamente la tasa de letalidad hospitalaria',
      D: 'Descartar la enfermedad con alta confianza cuando el resultado es negativo',
    },
    e: 'Clave correcta (D — Descartar la enfermedad con alta confianza cuando el resultado es negativo): Una prueba con sensibilidad muy alta (96%) presenta muy pocos falsos negativos y un alto valor predictivo negativo (regla SnNout: Sensitive test, Negative rules OUT), lo que la hace ideal para tamizaje y descarte inicial.\n\nDescarte de alternativas: Se descartan A (para confirmar se requiere alta especificidad, regla SpPin), B y C (no corresponden al desempeño diagnóstico de sensibilidad/especificidad).',
    b: [
      'Instituto Nacional de Salud (INS — MINSA Perú). Metodología de Investigación en Salud y Evaluación de Pruebas Diagnósticas.',
      'Fletcher RH, Fletcher SW, Fletcher GS. Epidemiología Clínica (6.ª ed.).',
      'Gordis L, Celentano DD, Szklo M. Gordis: Epidemiología (6.ª ed.).',
    ],
  },
  '10': {
    a: 'GES',
    k: 'C',
    q: '[Muestra] En el sistema de categorización de establecimientos de salud del Perú (MINSA), ¿qué característica diferencia principalmente a un establecimiento del nivel I-4 respecto a un I-3?',
    o: {
      A: 'Cuenta con unidad de cuidados intensivos y subespecialidades',
      B: 'Atiende únicamente con personal técnico de enfermería',
      C: 'Dispone de internamiento (generalmente materno-infantil) además de consulta externa',
      D: 'Realiza cirugías de alta complejidad las 24 horas',
    },
    e: 'Clave correcta (C — Dispone de internamiento (generalmente materno-infantil) además de consulta externa): Según la NTS N.° 021-MINSA/DGSP-V.03, en el primer nivel de atención la categoría I-4 (Centro de Salud con Internamiento) se diferencia del I-3 por contar con camas de internamiento de corta estancia orientadas principalmente a la atención materno-perinatal y emergencias básicas.\n\nDescarte de alternativas: Se descartan A y D (propios de hospitales de segundo y tercer nivel) y B (corresponde a puestos de salud I-1).',
    b: [
      'MINSA Perú. NTS N.° 021-MINSA/DGSP-V.03 (RM N.° 546-2011/MINSA): Categorías de Establecimientos del Sector Salud.',
      'Malagón-Londoño G, Pontón G, Reynales J. Administración Hospitalaria (4.ª ed.).',
    ],
  },
};
