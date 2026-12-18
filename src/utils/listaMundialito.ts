// PDF con la lista de buena fe del Mundialito de una escuela
export interface JugadorLista {
  apellido: string;
  nombre: string;
  dni: string;
  fecha_nacimiento: string;
}

const fechaAr = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
const dniPuntos = (dni: string) => dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export async function descargarListaMundialito(escuela: string, jugadores: JugadorLista[]) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 14;
  const anio = new Date().getMonth() === 11 ? new Date().getFullYear() + 1 : new Date().getFullYear();
  const ordenados = [...jugadores].sort(
    (a, b) => a.fecha_nacimiento.localeCompare(b.fecha_nacimiento) || a.apellido.localeCompare(b.apellido)
  );

  const encabezado = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(`MUNDIALITO ${anio} - LISTA DE BUENA FE`, 105, 18, { align: 'center' });
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`Escuela / club: ${escuela}`, M, 27);
    doc.text(`Jugadores: ${ordenados.length}`, 210 - M, 27, { align: 'right' });
    doc.setFillColor(11, 27, 63);
    doc.rect(M, 31, 210 - M * 2, 8, 'F');
    doc.setTextColor(255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('N°', M + 3, 36.3);
    doc.text('APELLIDO Y NOMBRE', M + 14, 36.3);
    doc.text('D.N.I.', 130, 36.3);
    doc.text('FECHA NAC.', 158, 36.3);
    doc.text('CAT.', 186, 36.3);
    doc.setTextColor(0);
  };

  encabezado();
  let y = 39;
  ordenados.forEach((j, i) => {
    if (y > 275) {
      doc.addPage();
      encabezado();
      y = 39;
    }
    if (i % 2 === 1) {
      doc.setFillColor(243, 245, 249);
      doc.rect(M, y, 210 - M * 2, 7.5, 'F');
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(String(i + 1), M + 3, y + 5.2);
    doc.text(`${j.apellido.toUpperCase()}, ${j.nombre}`.slice(0, 52), M + 14, y + 5.2);
    doc.text(dniPuntos(j.dni), 130, y + 5.2);
    doc.text(fechaAr(j.fecha_nacimiento), 158, y + 5.2);
    doc.text(j.fecha_nacimiento.slice(0, 4), 186, y + 5.2);
    y += 7.5;
  });

  y = Math.max(y + 22, 250);
  if (y > 280) {
    doc.addPage();
    y = 40;
  }
  doc.setDrawColor(80);
  doc.line(M + 6, y, M + 76, y);
  doc.line(210 - M - 76, y, 210 - M - 6, y);
  doc.setFontSize(8.5);
  doc.text('FIRMA Y ACLARACIÓN DEL COORDINADOR', M + 41, y + 4.5, { align: 'center' });
  doc.text('SELLO DE LA ESCUELA / CLUB', 210 - M - 41, y + 4.5, { align: 'center' });

  doc.save(`lista-mundialito-${escuela.replace(/\s+/g, '-').toLowerCase()}.pdf`);
}
