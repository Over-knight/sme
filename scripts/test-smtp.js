import nodemailer from 'nodemailer';

// Test SMTP connection
async function testSMTP() {
  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: {
      user: 'lilvickydsecond@gmail.com',
      pass: 'sbyc byrt wyvw eljc'
    },
    debug: true, // Enable debug output
    logger: true // Log to console
  });

  try {
    console.log('🔍 Testing SMTP connection...');
    
    // Test connection
    await transporter.verify();
    console.log('✅ SMTP connection successful!');
    
    // Try sending a test email
    console.log('📧 Sending test email...');
    const result = await transporter.sendMail({
      from: '"Test App" <lilvickydsecond@gmail.com>',
      to: 'lilvickydsecond@gmail.com',
      subject: 'SMTP Test',
      text: 'If you receive this, SMTP is working!'
    });
    
    console.log('✅ Email sent successfully!', result.messageId);
  } catch (error) {
    console.error('❌ SMTP Error:', error.message);
    console.error('Full error:', error);
  }
}

testSMTP();