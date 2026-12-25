import { toOrigins } from './origins';

it('reduces each line to its origin and adds https', () => {
  expect(toOrigins('club.example\n https://www.club.example/book \r\n\n')).toEqual({
    origins: ['https://club.example', 'https://www.club.example'],
  });
  expect(toOrigins('http://localhost:8080/x\nCLUB.example:443\nclub.example')).toEqual({
    origins: ['http://localhost:8080', 'https://club.example'],
  });
  expect(toOrigins('клуб.укр')).toEqual({ origins: ['https://xn--90ard6a.xn--j1amh'] });
  expect(toOrigins('')).toEqual({ origins: [] });
});

it.each([
  '*.club.example',
  'http://club.example',
  'https://club.example;script-src',
  'mailto:someone@club.example',
  'two words',
])('refuses %s, naming the line', (line) => {
  expect(toOrigins(`club.example\n${line}`)).toEqual({ badLine: line });
});

it('takes at most 20 distinct websites', () => {
  const lines = (n: number) => Array.from({ length: n }, (_, i) => `s${i}.example`).join('\n');
  expect(toOrigins(lines(20))).toHaveProperty('origins');
  expect(toOrigins(lines(21))).toEqual({ tooMany: 20 });
});
