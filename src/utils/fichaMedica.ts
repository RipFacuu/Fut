// Ficha médica / declaración jurada de antecedentes clínicos (Liga Participando)

export const ANTECEDENTES: { key: string; label: string }[] = [
  { key: 'mareos', label: 'Mareos' },
  { key: 'desmayos', label: 'Desmayos y/o desvanecimientos' },
  { key: 'convulsiones', label: 'Convulsiones' },
  { key: 'hemorragias', label: 'Hemorragias' },
  { key: 'palpitaciones', label: 'Palpitaciones' },
  { key: 'dificultad_respirar', label: 'Dificultad para respirar, asfixia' },
  { key: 'dolor_pecho', label: 'Dolor o ardor en el pecho' },
  { key: 'cirugias', label: 'Cirugías' },
  { key: 'alergias', label: 'Reacciones alérgicas (necesitó atención médica)' },
  { key: 'oseos_musculares', label: 'Problemas óseos / musculares' },
  { key: 'asma', label: 'Asma' },
  { key: 'hipertension', label: 'Hipertensión arterial (presión alta)' },
  { key: 'hipotension', label: 'Hipotensión arterial (presión baja)' },
  { key: 'cardiacas', label: 'Enfermedades cardíacas' },
  { key: 'epilepsia', label: 'Epilepsia' },
  { key: 'diabetes', label: 'Diabetes' },
  { key: 'endocrinos', label: 'Trastornos endocrinos (hipo e hipertiroidismo)' },
  { key: 'coagulacion', label: 'Trastornos de la coagulación de la sangre' },
  { key: 'osteoporosis', label: 'Osteoporosis' },
  { key: 'otra', label: 'Cualquier otra condición médica' },
];

export const DECLARACION =
  'Declaro que las respuestas son verdaderas y me hago responsable si he falseado u ocultado la verdad. ' +
  'Asimismo quedo obligado a informar cualquier cambio de la información anterior, como así también a evitar ' +
  'toda situación de exceso en la práctica deportiva, realizando tareas acordes a su capacidad y respetando las ' +
  'indicaciones de los profesores. Manifiesto que el jugador tiene apto médico a los fines de realizar actividades deportivas.';

export interface FichaMedica {
  direccion: string;
  cp: string;
  telefono: string;
  altura: string;
  peso: string;
  obra_social: string;
  tel_emergencia: string;
  servicio_emergencia: string;
  tel_servicio_emergencia: string;
  antecedentes: Record<string, boolean>;
  detalle_antecedentes: string;
  medicacion: string;
  firma: string;
  acepta: boolean;
  fecha?: string;
}

export const fichaVacia = (): FichaMedica => ({
  direccion: '',
  cp: '',
  telefono: '',
  altura: '',
  peso: '',
  obra_social: '',
  tel_emergencia: '',
  servicio_emergencia: '',
  tel_servicio_emergencia: '',
  antecedentes: {},
  detalle_antecedentes: '',
  medicacion: '',
  firma: '',
  acepta: false,
});

export const antecedentesPositivos = (f?: FichaMedica | null) =>
  f?.antecedentes ? ANTECEDENTES.filter((a) => f.antecedentes[a.key]).map((a) => a.label) : [];

export const tieneAlertaMedica = (f?: FichaMedica | null) =>
  antecedentesPositivos(f).length > 0 || !!(f?.medicacion && f.medicacion.trim() && !/^no\b|^ninguna/i.test(f.medicacion.trim()));

interface DatosFicha {
  escuela: string;
  nombre: string;
  apellido: string;
  dni: string;
  fechaNacimiento: string; // yyyy-mm-dd
  tutorTelefono: string;
  ficha: FichaMedica;
}

const fechaAr = (iso?: string) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};

/** Genera el PDF de la ficha médica completa (A4), con el formato de la liga. */
export async function descargarFichaPdf(d: DatosFicha) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const f = d.ficha;
  const M = 14;
  const W = 210 - M * 2;
  let y = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('“LIGA PARTICIPANDO 2027”', 105, y, { align: 'center' });
  y += 6;
  doc.setFontSize(10);
  doc.text('FICHA MÉDICA - DECLARACIÓN JURADA DE ANTECEDENTES CLÍNICOS', 105, y, { align: 'center' });
  y += 8;

  const campo = (label: string, valor: string, x: number, ancho: number) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(label, x, y);
    const lw = doc.getTextWidth(label) + 1.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const txt = doc.splitTextToSize(valor || '-', ancho - lw)[0] || '';
    doc.text(txt, x + lw, y);
    doc.setDrawColor(180);
    doc.line(x + lw, y + 1, x + ancho - 2, y + 1);
  };
  const fila = (items: [string, string, number][]) => {
    let x = M;
    items.forEach(([l, v, frac]) => {
      campo(l, v, x, W * frac);
      x += W * frac;
    });
    y += 7.5;
  };

  fila([['FECHA:', fechaAr(f.fecha), 0.3], ['CLUB O ESCUELA:', d.escuela, 0.7]]);
  fila([['NOMBRE Y APELLIDO:', `${d.nombre} ${d.apellido}`, 1]]);
  fila([['FECHA DE NAC.:', fechaAr(d.fechaNacimiento), 0.5], ['D.N.I.:', d.dni, 0.5]]);
  fila([['DIRECCIÓN:', f.direccion, 0.72], ['C.P.:', f.cp, 0.28]]);
  fila([['T.E.:', f.telefono, 0.5], ['CELULAR:', d.tutorTelefono, 0.5]]);
  fila([['ALTURA:', f.altura, 0.25], ['PESO:', f.peso, 0.25], ['OB. SOCIAL:', f.obra_social, 0.5]]);
  fila([['EN CASO DE EMERGENCIA COMUNICARSE AL T.E.:', f.tel_emergencia, 1]]);
  fila([['POSEE SERVICIO DE EMERGENCIA?', f.servicio_emergencia || 'No', 0.6], ['T.E.:', f.tel_servicio_emergencia, 0.4]]);

  y += 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('¿PADECE ALGUNA ALTERACIÓN Y/O ENFERMEDAD? (marcado con una cruz)', M, y);
  y += 3;

  // Tabla SI / NO
  const colSi = M + W - 24;
  const colNo = M + W - 12;
  const rh = 6.2;
  doc.setFillColor(235, 239, 245);
  doc.rect(M, y, W, rh, 'F');
  doc.setFontSize(8.5);
  doc.text('ANTECEDENTE', M + 2, y + 4.2);
  doc.text('SI', colSi + 6, y + 4.2, { align: 'center' });
  doc.text('NO', colNo + 6, y + 4.2, { align: 'center' });
  y += rh;
  doc.setDrawColor(200);
  ANTECEDENTES.forEach((a) => {
    const si = !!f.antecedentes?.[a.key];
    doc.setFont('helvetica', si ? 'bold' : 'normal');
    doc.setFontSize(9);
    doc.text(a.label.toUpperCase(), M + 2, y + 4.3);
    doc.rect(M, y, W, rh);
    doc.line(colSi, y, colSi, y + rh);
    doc.line(colNo, y, colNo, y + rh);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('X', (si ? colSi : colNo) + 6, y + 4.6, { align: 'center' });
    y += rh;
  });

  y += 6;
  const parrafo = (titulo: string, texto: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(titulo, M, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const lineas = doc.splitTextToSize(texto || '-', W);
    doc.text(lineas, M, y);
    y += lineas.length * 4.3 + 2.5;
  };
  if (f.detalle_antecedentes?.trim()) parrafo('DETALLE DE LOS ANTECEDENTES:', f.detalle_antecedentes);
  parrafo('¿CONSUME MEDICACIÓN PRESCRIPTA O NO PRESCRIPTA? ¿CUÁLES?', f.medicacion || 'No');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const decl = doc.splitTextToSize(DECLARACION.toUpperCase(), W);
  doc.text(decl, M, y);
  y += decl.length * 3.8 + 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(f.firma || '', 105, y, { align: 'center' });
  doc.setDrawColor(60);
  doc.line(55, y + 2, 155, y + 2);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('FIRMA Y ACLARACIÓN DE LOS PADRES Y/O TUTORES', 105, y + 6, { align: 'center' });
  doc.setFontSize(7);
  doc.setTextColor(120);
  doc.text(`Aceptado en línea el ${fechaAr(f.fecha)} desde tuligalp.com`, 105, y + 10, { align: 'center' });

  doc.save(`Ficha medica - ${d.apellido} ${d.nombre}.pdf`);
}
