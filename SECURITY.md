# Security Policy

## Supported Versions

We release security updates for the following versions of the NITHUB Space Management Backend:

| Version | Supported          | Notes                    |
| ------- | ------------------ | ------------------------ |
| 1.0.x   | :white_check_mark: | Current stable version   |
| < 1.0   | :x:                | Pre-release versions     |

## Security Features

### Authentication & Authorization
- JWT-based authentication with access and refresh tokens
- Role-based access control (Guest, User, Admin, Super Admin)
- OAuth 2.0 integration with Google
- Two-factor authentication (2FA) support
- Secure password hashing with bcrypt

### Input Validation & Protection
- Joi schema validation for all API inputs
- XSS protection through input sanitization
- SQL injection prevention through Mongoose ODM
- Request size limits (10MB for JSON payloads)
- CORS configuration with specific allowed origins

### Rate Limiting & DDoS Protection
- Redis-backed rate limiting per IP address
- Endpoint-specific rate limits:
  - Login attempts: 5 per 15 minutes
  - Registration: 3 per hour
  - Password reset: 3 per hour
  - General API: 1000 per hour
  - Admin operations: Enhanced restrictions

### Session & Cookie Security
- HTTP-only secure cookies
- Session-based booking timeouts
- CSRF protection via SameSite attributes
- Secure cookie configuration for production

### Network Security
- Helmet.js security headers
- SSL/TLS encryption in production
- Trust proxy configuration
- Environment-specific CORS policies

## Reporting a Vulnerability

We take security vulnerabilities seriously. If you discover a security issue, please follow these steps:

### Where to Report
- **Email**: Send details to `security@nithub.unilag.edu.ng`
- **Subject Line**: `[SECURITY] Space Management Backend - [Brief Description]`
- **GitHub Issues**: For non-sensitive issues, you may create a private security advisory

### What to Include
Please provide the following information:
- Description of the vulnerability
- Steps to reproduce the issue
- Potential impact assessment
- Suggested mitigation (if any)
- Your contact information

### Response Timeline
- **Initial Response**: Within 48 hours of report
- **Assessment**: Within 1 week for initial vulnerability assessment
- **Resolution**: Security patches will be released within 2-4 weeks depending on severity
- **Disclosure**: Coordinated disclosure after patch is available

### Severity Levels
- **Critical**: Immediate threat to user data or system integrity
- **High**: Potential for unauthorized access or data exposure
- **Medium**: Limited impact or requires specific conditions
- **Low**: Minor issues with minimal security impact

### What to Expect
- **Acknowledged Reports**: You'll receive confirmation and tracking information
- **Valid Vulnerabilities**: We'll work with you on responsible disclosure
- **Invalid Reports**: We'll explain why the issue doesn't constitute a security vulnerability
- **Recognition**: Security researchers may be credited in our security acknowledgments

## Security Best Practices for Users

### For Administrators
- Use strong, unique passwords for admin accounts
- Enable two-factor authentication when available
- Regularly review user permissions and roles
- Monitor system logs for suspicious activity
- Keep the application updated to the latest version

### For Developers
- Never commit sensitive data to version control
- Use environment variables for all secrets
- Follow secure coding practices
- Regularly update dependencies
- Run security scans on code changes

### For API Consumers
- Store API tokens securely
- Use HTTPS for all API communications
- Implement proper error handling
- Respect rate limiting policies
- Report any suspected security issues

## Security Incident Response

In case of a confirmed security incident:
1. The security team will be notified immediately
2. Affected systems may be temporarily isolated
3. Users will be notified if their data may be compromised
4. A post-incident report will be published after resolution

## Compliance & Standards

This application follows:
- OWASP Top 10 security guidelines
- Node.js security best practices
- MongoDB security recommendations
- JWT security standards (RFC 7519)

## Security Contact

For security-related questions or concerns:
- **Security Team**: security@nithub.unilag.edu.ng
- **Development Team**: dev@nithub.unilag.edu.ng
- **Project Maintainer**: Contact through GitHub issues for general questions

---

**Note**: This security policy is reviewed and updated quarterly. Last updated: September 2025.
