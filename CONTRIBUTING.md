# Contributing to NITHUB Space Management (Backend)

Thank you for your interest in contributing to the Space Management backend! We welcome bug reports, feature requests, and code improvements.

## Table of Contents

- [Getting Started](#getting-started)
- [How to Contribute](#how-to-contribute)
  - [Reporting Bugs](#reporting-bugs)
  - [Suggesting Features](#suggesting-features)
  - [Code Contributions](#code-contributions)
    - [Development Workflow](#development-workflow)
      - [Branch Naming Rules](#branch-naming-rules)
      - [Commit Message Rules](#commit-message-rules)
    - [Submitting Pull Requests](#submitting-pull-requests)

---

## Getting Started

1. **Clone the repository**

   ```bash
   git clone https://github.com/nithubunilag/space-management-be.git
   ```

2. **Navigate into the project**

   ```bash
   cd space-management-be
   ```

3. **Install dependencies**

   ```bash
   npm install
   ```

4. **Run in development mode**
   ```bash
   npm run dev
   ```
   This starts the server with ts-node and restarts on file changes via nodemon.

## How to Contribute

### Reporting Bugs

Please open an issue at
https://github.com/nithubunilag/space-management-be/issues

Include steps to reproduce, expected vs. actual behavior, and any relevant logs or screenshots.

### Suggesting Features

Create a feature request issue describing your proposal, why it's needed, and how you envision it working.

### Code Contributions

#### Development Workflow

1. **Create a feature branch**

   ```bash
   git checkout -b feat/<ISSUE#>-short-description
   ```

2. **Implement your changes**

3. **Run lint, build, and tests locally**
   ```bash
   npm run lint
   npm run build
   npm test
   ```

##### Branch Naming Rules

- Prefix with the type of work:
  - `feat/` for new features
  - `fix/` for bug fixes
  - `chore/` for maintenance tasks
  - `docs/` for documentation
- Include the issue or ticket number: `<ISSUE#>`
- Use kebab-case for readability:
  ```
  feat/123-add-user-authentication
  ```

##### Commit Message Rules

- Use the imperative tense and prefix with a type:
  ```
  feat: add user registration endpoint
  fix: correct password hashing logic
  chore: update dependencies
  ```
- Optionally include issue number in parentheses:
  ```
  feat(123): add user registration endpoint
  ```

#### Submitting Pull Requests

1. **Push your branch to GitHub:**

   ```bash
   git push origin feat/123-add-user-authentication
   ```

2. **On the repo page, click Compare & pull request.**

3. **Fill in:**
   - Title: Prefix with the ticket/issue number, e.g. `#123 feat: add user registration endpoint`
   - Description: Summarize what you did and why.

4. **Request review from the backend team.**

5. **Ensure all CI checks (lint, build, tests) pass before merging.**

6. **Do not merge your own pull request—wait for at least one approval.**

Thank you for helping improve the Space Management backend!
