// Validates docs/openapi.yaml with two independent validators:
// Spectral (official OAS ruleset, zero errors and warnings allowed) and swagger-parser.
const fs = require('fs');
const { Spectral } = require('@stoplight/spectral-core');
const { oas } = require('@stoplight/spectral-rulesets');
const SwaggerParser = require('@apidevtools/swagger-parser');
(async () => {
  const raw = fs.readFileSync('docs/openapi.yaml', 'utf8');
  const spectral = new Spectral(); spectral.setRuleset(oas);
  const results = await spectral.run(raw);
  const bad = results.filter((r) => r.severity <= 1);
  console.log('Spectral errors/warnings:', bad.length);
  if (bad.length) process.exitCode = 1;
  for (const r of bad.slice(0, 25)) console.log(r.severity, r.code, r.path.join('.'), '-', r.message);
  await SwaggerParser.validate('docs/openapi.yaml');
  console.log('swagger-parser: valid');
})().catch((e) => { console.error('INVALID', e.message); process.exit(1); });
