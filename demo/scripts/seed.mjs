#!/usr/bin/env node
// The demo's starting point (snapshot «base»): what exists before section A. Everything is invented.
//   · the owner (bootstrap) and the presenter, «Administrador Demo», with Reclutamiento, Reportes de reclutamiento and Usuarios
//     (no Nómina: the demo shows Reclutamiento only, D101);
//   · this year's and next year's LFT holidays and a few puestos;
//   · a little history so the screens are not empty: one recruiter, two clients, two vacantes and their candidatos.
// HEB, Mónica Soto, the vacante «HEB – Auxiliar de limpieza», Juan Pérez and Ana López are created live by the stories.
import { as, client, internal, signIn, signUp } from '../lib/api.mjs';
import { log } from '../lib/stack.mjs';

export const OWNER = { email: 'edgar@demo.test', name: 'Edgar Rodríguez' };
export const PRESENTER = { email: 'demo@demo.test', name: 'Administrador Demo' };
const RECRUITER = { email: 'laura.trevino@demo.test', name: 'Laura Treviño', phone: '8115550177' };

const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

export async function seed() {
  await signUp(OWNER.email, OWNER.name);
  const boot = await internal('bootstrap', { email: OWNER.email, displayName: OWNER.name });
  if (boot.status !== 200 && boot.status !== 409) throw new Error(`bootstrap failed (${boot.status}): ${JSON.stringify(boot.body)}`);
  const owner = client((await signIn(OWNER.email)).idToken);

  const year = new Date().getFullYear();
  for (const y of [year, year + 1]) await owner('POST', '/v1/catalogs/holidays/statutory', { year: y });
  const catalogs = await owner('GET', '/v1/catalogs');
  const have = new Set(catalogs.positions.map((p) => p.nameEs));
  for (const nameEs of ['Auxiliar de limpieza', 'Ayudante general', 'Operador de montacargas', 'Cajero']) {
    if (!have.has(nameEs)) await owner('POST', '/v1/catalogs/positions', { nameEs });
  }

  const users = await owner('GET', '/v1/users');
  const invite = async (person, role, grants) => {
    if (users.some((u) => u.email === person.email)) return;
    await signUp(person.email, person.name);
    await owner('POST', '/v1/users', {
      email: person.email, displayName: person.name, role, clientId: null, grants, clientContactId: null, phone: person.phone ?? null,
    });
  };
  await invite(PRESENTER, 'administrator', [
    { module: 'recruiting', clientId: null },
    { module: 'recruiting_reports', clientId: null },
    { module: 'users', clientId: null },
  ]);
  await invite(RECRUITER, 'recruiter', null);

  if ((await owner('GET', '/v1/openings')).length > 0) return;
  const zone = (name) => catalogs.zones.find((z) => z.nameEs === name)?.id ?? null;
  const recruiterId = (await owner('GET', '/v1/recruiters')).find((r) => r.displayName === RECRUITER.name).id;

  const history = [
    {
      client: { shortName: 'DISTRIBUIDORA NORTE', legalName: 'DISTRIBUIDORA NORTE DEMO SA DE CV', rfc: 'DND010101AB1', contact: ['Rosa Elizondo', 'rosa.elizondo@demo.test', '8110000001'] },
      site: ['Bodega Apodaca', 'Apodaca'],
      opening: { positionName: 'Operador de montacargas', headcountRequested: 2, monthlySalary: '14500.00', requestedAt: daysAgo(21) },
      candidates: [
        ['Luis', 'Garza', 'Leal', 'referral', 'hired'],
        ['Carlos', 'Rangel', 'Pérez', 'facebook', 'interview'],
        ['Jorge', 'Salazar', 'Tamez', 'job_board', 'not_suitable'],
      ],
    },
    {
      client: { shortName: 'LOGÍSTICA CUMBRES', legalName: 'LOGISTICA CUMBRES DEMO SA DE CV', rfc: 'LCD020202CD2', contact: ['Héctor Cantú', 'hector.cantu@demo.test', '8110000002'] },
      site: ['Centro de distribución', 'General Escobedo'],
      opening: { positionName: 'Ayudante general', headcountRequested: 3, monthlySalary: '11200.00', requestedAt: daysAgo(9) },
      candidates: [
        ['María', 'Treviño', 'Saldaña', 'whatsapp', 'contacted'],
        ['Patricia', 'Moreno', 'Ríos', 'facebook', 'new'],
      ],
    },
  ];
  for (const h of history) {
    const created = await owner('POST', '/v1/clients', {
      shortName: h.client.shortName,
      legalName: h.client.legalName,
      rfc: h.client.rfc,
      primaryContact: { fullName: h.client.contact[0], email: h.client.contact[1], phone: h.client.contact[2] },
    });
    await owner('POST', `/v1/clients/${created.id}/sites`, { name: h.site[0], zoneId: zone(h.site[1]), street: null, extNumber: null, neighborhood: null, postalCode: null, municipality: null, state: null, isActive: true });
    const opening = await owner('POST', '/v1/openings', {
      clientId: created.id,
      zoneId: zone(h.site[1]),
      ...h.opening,
      benefits: null,
      schedule: 'Lunes a sábado, 7:00 a 15:00',
      paymentBankIds: null,
      educationLevelId: null,
      yearsExperience: null,
      requiredExperience: null,
      genderRequirement: 'unspecified',
      ageRange: '18 a 50',
      priority: 'medium',
      leadRecruiterId: recruiterId,
      documentTemplateId: null,
      visibleToClient: true,
      notes: null,
    });
    for (const [i, [firstNames, paternal, maternal, source, stage]] of h.candidates.entries()) {
      const candidate = await owner('POST', '/v1/candidates', {
        personId: null,
        person: {
          firstNames, lastNamePaternal: paternal, lastNameMaternal: maternal, birthDate: null, birthState: null, gender: null, isForeign: false,
          curp: null, rfc: null, nss: null, mobilePhone: `81100001${String(i).padStart(2, '0')}`, email: null, street: null, extNumber: null,
          neighborhood: null, postalCode: null, municipality: null, state: null, source: null, notes: null,
        },
        jobOpeningId: opening.id,
        source,
        offeredSalary: h.opening.monthlySalary,
        comments: null,
        capturedAt: daysAgo(7 - i),
      });
      const reason = { not_suitable: 'No aprobó la entrevista' }[stage] ?? null;
      if (stage !== 'new') await owner('POST', `/v1/candidates/${candidate.id}/stage`, { stage, reason, hiredAt: stage === 'hired' ? daysAgo(2) : null });
    }
  }
  // The presenter's own session must work with the demo password (checked here, not at the first story).
  await as(PRESENTER.email);
  log(`seed: owner ${OWNER.email}, presenter ${PRESENTER.email}, 2 clients, 2 vacantes, 5 candidatos`);
}

if (import.meta.url === `file://${process.argv[1]}`) await seed();
