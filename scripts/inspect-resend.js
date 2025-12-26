#!/usr/bin/env node
(async () => {
  try {
    const mod = await import('resend');
    console.log('resend module keys:', Object.keys(mod));
    console.log('typeof module:', typeof mod);
    console.log('module.default present?', !!mod.default);
    if (mod.default) {
      console.log('typeof default:', typeof mod.default);
    }
    console.log('sample inspect complete');
  } catch (err) {
    console.error('Failed to import resend:', err);
    process.exit(1);
  }
})();
