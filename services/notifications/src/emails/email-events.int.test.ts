import { randomUUID } from 'node:crypto';
import { waitFor } from '../test-support/wait.js';
import {
  makeEvent,
  publishAndWait,
  publishEvent,
  resetDb,
  type Infra,
  type RunningApp,
  startApp,
  startInfra,
} from '../test-support/harness.js';

let infra: Infra;
let app: RunningApp;
beforeAll(async () => {
  infra = await startInfra();
  app = await startApp(infra);
});
afterAll(async () => {
  await app?.close();
  await infra?.stop();
});
beforeEach(async () => {
  await resetDb(infra);
  app.logs.lines.length = 0;
  infra.catalog.venue('Padel Club Lisboa', 'Europe/Lisbon');
});

const emailsOf = async (bookingId: string) =>
  (await infra.admin.query('SELECT * FROM emails WHERE booking_id = $1 ORDER BY kind', [bookingId]))
    .rows;
const register = (userId: string) =>
  publishAndWait(infra, makeEvent('user.registered', { userId, email: 'client@reservo.local' }));

test('a paid booking sends one confirmation in the venue local time', async () => {
  const [userId, bookingId] = [randomUUID(), randomUUID()];
  await register(userId);
  await publishAndWait(infra, makeEvent('booking.confirmed', { userId, bookingId }));

  const rows = await emailsOf(bookingId);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    kind: 'confirmed',
    recipient: 'client@reservo.local',
    subject: 'Booking confirmed',
  });
  expect(rows[0].body).toContain('Padel Club Lisboa');
  expect(rows[0].body).toContain('18:00–19:00 Europe/Lisbon');
  await waitFor(() => Promise.resolve(app.logs.where('email sent').length === 1));
  expect(app.logs.where('email sent')[0]).toMatchObject({
    to: 'client@reservo.local',
    subject: 'Booking confirmed',
  });
});

test('a client who cancels gets a cancellation email', async () => {
  const [userId, bookingId] = [randomUUID(), randomUUID()];
  await register(userId);
  await publishAndWait(infra, makeEvent('booking.held', { userId, bookingId }));
  await publishAndWait(infra, makeEvent('booking.cancelled', { bookingId }));

  const rows = await emailsOf(bookingId);
  expect(rows.map((r) => [r.kind, r.recipient, r.subject])).toEqual([
    ['cancelled', 'client@reservo.local', 'Booking cancelled'],
  ]);
});

test.each([
  ['owner', 'Court flooded', 'cancelled by the venue'],
  ['staff', 'Venue closed', 'cancelled by Reservo'],
] as const)(
  'a cancellation by %s gives the reason and the refund',
  async (cancelledBy, reason, text) => {
    const [userId, bookingId] = [randomUUID(), randomUUID()];
    await register(userId);
    await publishAndWait(infra, makeEvent('booking.held', { userId, bookingId }));
    await publishAndWait(infra, makeEvent('booking.cancelled', { bookingId, cancelledBy, reason }));

    const [row, ...more] = await emailsOf(bookingId);
    expect(more).toHaveLength(0);
    expect(row.body).toContain(text);
    expect(row.body).toContain(reason);
    expect(row.body).toContain('full amount will be refunded');
  },
);

test('a redelivered confirmation (same id or a new event) yields one email', async () => {
  const [userId, bookingId] = [randomUUID(), randomUUID()];
  await register(userId);
  const event = makeEvent('booking.confirmed', { userId, bookingId });
  await publishAndWait(infra, event);
  await publishEvent(infra, event);
  await publishAndWait(infra, makeEvent('booking.confirmed', { userId, bookingId }));

  expect(await emailsOf(bookingId)).toHaveLength(1);
  expect(app.logs.where('email sent')).toHaveLength(1);
});

test('a user registered before Notifications ran gets a warning, no email, and an ack', async () => {
  const [userId, bookingId] = [randomUUID(), randomUUID()];
  await publishAndWait(infra, makeEvent('booking.confirmed', { userId, bookingId }));

  expect(await emailsOf(bookingId)).toHaveLength(0);
  const [warning] = app.logs.where('no recipient for booking email');
  expect(warning).toMatchObject({ bookingId });
  expect(app.logs.text).not.toContain('@');
});

test('a cancellation without a seen hold gets a warning and no email', async () => {
  const bookingId = randomUUID();
  await register(randomUUID());
  await publishAndWait(infra, makeEvent('booking.cancelled', { bookingId }));

  expect(await emailsOf(bookingId)).toHaveLength(0);
  expect(app.logs.where('no recipient for booking email')[0]).toMatchObject({ bookingId });
});

test('with Catalog down the event is retried and the email follows once it answers', async () => {
  const [userId, bookingId] = [randomUUID(), randomUUID()];
  await register(userId);
  infra.catalog.respond({ status: 503 });
  await publishEvent(infra, makeEvent('booking.confirmed', { userId, bookingId }));
  await waitFor(() => Promise.resolve(infra.catalog.requests.length > 0));
  expect(await emailsOf(bookingId)).toHaveLength(0);

  infra.catalog.venue('Padel Club Lisboa', 'Europe/Lisbon');
  await waitFor(async () => (await emailsOf(bookingId)).length === 1);
  await waitFor(() => Promise.resolve(app.logs.where('email sent').length === 1));
});

test('a venue suspended after the confirmation keeps its name and local time', async () => {
  const [userId, bookingId, venueId] = [randomUUID(), randomUUID(), randomUUID()];
  await register(userId);
  await publishAndWait(infra, makeEvent('booking.held', { userId, bookingId, venueId }));
  await publishAndWait(infra, makeEvent('booking.confirmed', { userId, bookingId, venueId }));
  infra.catalog.respond({ status: 404 });
  await publishAndWait(
    infra,
    makeEvent('booking.cancelled', { bookingId, venueId, cancelledBy: 'staff', reason: 'Closed' }),
  );

  const [cancelled] = await emailsOf(bookingId);
  expect(cancelled.kind).toBe('cancelled');
  expect(cancelled.body).toContain('Padel Club Lisboa');
  expect(cancelled.body).toContain('18:00–19:00 Europe/Lisbon');
});

test('a venue never seen (404) still gets an email, in UTC without a venue name', async () => {
  const [userId, bookingId] = [randomUUID(), randomUUID()];
  await register(userId);
  infra.catalog.respond({ status: 404 });
  await publishAndWait(infra, makeEvent('booking.confirmed', { userId, bookingId }));

  const [row] = await emailsOf(bookingId);
  expect(row.body).toContain('18:00–19:00 UTC');
  expect(row.body).not.toContain('Padel');
  expect(app.logs.where('email sent')).toHaveLength(1);
});
