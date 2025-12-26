
(async () => {
  const [,, toArg] = process.argv;
  const to = toArg || process.env.TEST_SEND_TO;
  if (!to) {
    console.error('Usage: node scripts/test-resend.js recipient@example.com');
    process.exit(1);
  }

  try {
    const mod = await import('resend');
    const Resend = mod.default ?? mod;
    const client = new Resend(process.env.RESEND_API_KEY);

    console.log('Sending test email to', to);
    const resp = await client.emails.send({
      from: process.env.EMAIL_FROM || 'noreply@example.com',
      to,
      subject: 'Resend test',
      html: `<div><strong>Resend test</strong><p>Time: ${new Date().toISOString()}</p></div>`,
    });

    console.log('Resend response:', JSON.stringify(resp, null, 2));
  } catch (err) {
    console.error('Resend test failed:', err);
    if (err && err.response) {
      try {
        console.error('Response body:', await err.response.text());
      } catch (e) {
        // ignore
      }
    }
    process.exit(1);
  }
})();
