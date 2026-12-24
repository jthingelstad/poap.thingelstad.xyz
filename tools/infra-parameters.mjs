// The certificate the site stack should carry on this run.
//
// `attach` puts the validated certificate on the distribution. `plan` and
// `apply` must keep whatever the live stack already has: the site template
// has no CertificateArn output, so the value is read from the stack's own
// parameters. Passing '' here would take the hostname and the certificate
// off the live distribution.
export function certificateFor(mode, certificateOutputs, siteStack) {
  if (mode === 'attach') return certificateOutputs.CertificateArn;
  return (
    siteStack?.Parameters?.find((p) => p.ParameterKey === 'CertificateArn')
      ?.ParameterValue || ''
  );
}
