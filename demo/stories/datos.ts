/** The demo's sample data (docs/DEMO_HISTORIAS_DE_USUARIO.pdf, «Datos de ejemplo»). People and numbers are invented. */
export const HEB = {
  nombreCorto: 'HEB',
  razonSocial: 'HEB DEMO SA DE CV',
  rfc: 'HDE010101AA1',
  contacto: { nombre: 'Gabriela Villarreal', correo: 'gabriela.villarreal@demo.test', celular: '8120000001' },
  sitio: { nombre: 'Monterrey Centro', zona: 'Monterrey', cp: '64000' },
};

export const VACANTE = {
  puesto: 'Auxiliar de limpieza',
  nombre: 'HEB – Auxiliar de limpieza',
  solicitadas: '2',
  sueldo: '9800.00',
  horario: 'Lunes a sábado, 6:00 a 14:00',
  edad: '18-45',
};

export const MONICA = { nombre: 'Mónica Soto', correo: 'monica.soto@demo.test', celular: '8115550142' };

export const JUAN = {
  nombres: 'Juan',
  paterno: 'Pérez',
  materno: 'García',
  /** As tables and exports show a person: surnames first, in capitals. */
  nombre: 'PÉREZ GARCÍA JUAN',
  /** As headings, cards, the bell and the client portal speak of them (PLAN D111). */
  prosa: 'Juan Pérez García',
  correo: 'juan.perez@demo.test',
  celular: '8120000011',
  curp: 'PEGJ950312HNLRRN05',
  rfc: 'PEGJ950312AB1',
  nss: '12345678901',
};

export const ANA = {
  nombres: 'Ana',
  paterno: 'López',
  materno: 'Martínez',
  nombre: 'LÓPEZ MARTÍNEZ ANA',
  prosa: 'Ana López Martínez',
  correo: 'ana.lopez@demo.test',
  celular: '8120000012',
  curp: 'LOMA980705MNLPRN09',
};

/** A person of the seed (DISTRIBUIDORA NORTE, in Entrevista) whom HU-R9 reuses for HEB «Cajero». */
export const CARLOS = { nombre: 'RANGEL PÉREZ CARLOS', prosa: 'Carlos Rangel Pérez' };

/** The seed's background recruiter and vacante (not HEB). */
export const LAURA = { nombre: 'Laura Treviño', correo: 'laura.trevino@demo.test', celular: '8115550177' };
export const OTRA_VACANTE = 'DISTRIBUIDORA NORTE – Operador de montacargas';

/**
 * A third candidate for HEB, prepared in section D (HU-R8 Apto): he accepted the aviso and authorised sharing his data, so the
 * client sees him by name and answers «No me interesa» (HU-K6); «Cerrar a los demás» closes him in section E (HU-A10).
 */
export const PEDRO = {
  nombres: 'Pedro',
  paterno: 'Sánchez',
  materno: 'Leal',
  nombre: 'SÁNCHEZ LEAL PEDRO',
  prosa: 'Pedro Sánchez Leal',
  correo: 'pedro.sanchez@demo.test',
  celular: '8120000013',
};

/** The seed's other client vacante (Laura's), where Ana also applies in section E (HU-R8, «Otras postulaciones»). */
export const VACANTE_CUMBRES = 'LOGÍSTICA CUMBRES – Ayudante general';
