import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { certificateFor } from '../tools/infra-parameters.mjs';

const arn = 'arn:aws:acm:us-east-1:111111111111:certificate/abc';

test('plan and apply keep the certificate the live site stack has', () => {
  const live = {
    Parameters: [
      { ParameterKey: 'SiteBucket', ParameterValue: 'bucket' },
      { ParameterKey: 'CertificateArn', ParameterValue: arn },
    ],
    Outputs: [{ OutputKey: 'DistributionId', OutputValue: 'E1' }],
  };
  assert.equal(certificateFor('plan', {}, live), arn);
  assert.equal(certificateFor('apply', {}, live), arn);
  assert.equal(certificateFor('apply', {}, undefined), '');
  assert.equal(certificateFor('attach', { CertificateArn: arn }, live), arn);
});

test("the edge function's redirect stays on this site", () => {
  const template = JSON.parse(readFileSync('infra/site.json', 'utf8'));
  const handler = new Function(
    `${template.Resources.IndexFunction.Properties.FunctionCode}; return handler;`,
  )();
  const ask = (uri) => handler({ request: { uri } });
  assert.equal(ask('/about').headers.location.value, '/about/');
  // "//host/x" and "/\\host/x" in a Location header send a browser to host.
  assert.equal(
    ask('//example.com/x').headers.location.value,
    '/example.com/x/',
  );
  assert.equal(
    ask('/\\example.com/x').headers.location.value,
    '/example.com/x/',
  );
  assert.equal(ask('/about/').uri, '/about/index.html');
});
