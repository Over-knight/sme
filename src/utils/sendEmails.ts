// import nodemailer from 'nodemailer';
// export const sendVerificationEmail = async (email: string, token: string): Promise<boolean> => {
//   console.log(`Mock send email to ${email} with token: ${token}`);
//   return true;
// };

// // Create a transporter
// const transporter = nodemailer.createTransport({
//   host: process.env.EMAIL_HOST,
//   port: Number(process.env.EMAIL_PORT),
//   auth: {
//     user: process.env.EMAIL_USER,
//     pass: process.env.EMAIL_PASS,
//   },
// });

// // Function to send an email
// export const sendEmail = async (to: string, subject: string, html: string) => {
//   const mailOptions = {
//     from: '"My App" <no-reply@myapp.com>', // Replace as needed
//     to,
//     subject,
//     html,
//   };

//   await transporter.sendMail(mailOptions);
// };
