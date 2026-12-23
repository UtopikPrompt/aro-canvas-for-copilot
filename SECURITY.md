# Security Policy

## Supported versions

Security fixes are provided for the latest released version of Aro Agent
Monitor. Earlier releases are not maintained; please upgrade to the latest
release before reporting an issue.

## Reporting a vulnerability

Please do not report security vulnerabilities in public issues, pull requests,
or discussions.

GitHub's private vulnerability reporting was **disabled** for this repository
when this policy was checked on 2026-12-23. Because repository settings can
change, a maintainer should confirm the current state before advertising or
using the private form:

<https://github.com/UtopikPrompt/aro-canvas-for-copilot/security/advisories/new>

With GitHub CLI access, the corresponding check is:

```shell
gh api repos/UtopikPrompt/aro-canvas-for-copilot/private-vulnerability-reporting
```

If the response is `{"enabled":false}` or the form is unavailable, open a
public issue that asks for a private contact channel. Do not include
vulnerability details, proof-of-concept code, secrets, or personal data in that
issue. If the response is `{"enabled":true}`, use the private form and continue
to keep report details out of public issues.

Please include, where possible:

- the affected version (see `plugin.json`) and how you installed it;
- a description of the issue and its potential impact;
- steps to reproduce, or a minimal proof of concept shared privately;
- any suggested mitigation.

## What to expect

Maintainers will review each report, confirm whether it is a vulnerability, and
coordinate a fix and disclosure with you. No response-time guarantee is made.
Please allow time for a fix to be released before disclosing details publicly.

## Scope

This policy covers the code in this repository: the Aro Agent Monitor canvas
extension, its local monitor and status API, and the repository's tooling.
Vulnerabilities in GitHub Copilot, VS Code, Node.js, or other third-party
software should be reported to their respective maintainers.
